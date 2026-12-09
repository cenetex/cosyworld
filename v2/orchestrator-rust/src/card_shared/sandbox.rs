//! Warm QuickJS worker pool with per-call deadlines, eviction on fault/highwater, and cached bundle bytecode.
use rquickjs::{qjs, Context, Ctx, Error, Function, Runtime};
use std::{
    collections::VecDeque,
    ffi::CString,
    panic::{catch_unwind, AssertUnwindSafe},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc, Arc, Condvar, Mutex, OnceLock,
    },
    time::{Duration, Instant},
};

const PRELUDE: &str = "globalThis.Date = undefined; Math.random = () => { throw new Error('Randomness must come from the saved world.'); };";
const CLONE_MAX_DEPTH: usize = 128;

unsafe fn clone_js(
    ctx: *mut qjs::JSContext,
    val: qjs::JSValue,
    depth: usize,
) -> qjs::JSValue {
    let tag = qjs::JS_VALUE_GET_NORM_TAG(val);
    match tag {
        qjs::JS_TAG_NULL | qjs::JS_TAG_BOOL | qjs::JS_TAG_INT | qjs::JS_TAG_STRING => {
            qjs::JS_DupValue(ctx, val)
        }
        qjs::JS_TAG_FLOAT64 => {
            let mut f = 0.0_f64;
            if qjs::JS_ToFloat64(ctx, &mut f, val) < 0 {
                return qjs::JS_EXCEPTION;
            }
            if !f.is_finite() {
                qjs::JS_NULL
            } else if f == 0.0 {
                qjs::JS_MKVAL(qjs::JS_TAG_INT, 0)
            } else {
                qjs::JS_DupValue(ctx, val)
            }
        }
        qjs::JS_TAG_OBJECT => {
            if depth > CLONE_MAX_DEPTH {
                return qjs::JS_ThrowRangeError(ctx, c"Maximum clone depth exceeded".as_ptr());
            }
            if qjs::JS_IsArray(val) {
                let len_val = qjs::JS_GetPropertyStr(ctx, val, c"length".as_ptr());
                if qjs::JS_IsException(len_val) {
                    return qjs::JS_EXCEPTION;
                }
                let mut len = 0_u64;
                let rc = qjs::JS_ToIndex(ctx, &mut len, len_val);
                qjs::JS_FreeValue(ctx, len_val);
                if rc < 0 {
                    return qjs::JS_EXCEPTION;
                }
                if len > u32::MAX as u64 {
                    return qjs::JS_ThrowRangeError(ctx, c"Array too large to clone".as_ptr());
                }
                let out = qjs::JS_NewArray(ctx);
                if qjs::JS_IsException(out) {
                    return qjs::JS_EXCEPTION;
                }
                for i in 0..len as u32 {
                    let elem = qjs::JS_GetPropertyUint32(ctx, val, i);
                    if qjs::JS_IsException(elem) {
                        qjs::JS_FreeValue(ctx, out);
                        return qjs::JS_EXCEPTION;
                    }
                    let elem_tag = qjs::JS_VALUE_GET_NORM_TAG(elem);
                    let cloned = if elem_tag == qjs::JS_TAG_UNDEFINED
                        || elem_tag == qjs::JS_TAG_SYMBOL
                        || qjs::JS_IsFunction(ctx, elem)
                    {
                        qjs::JS_NULL
                    } else {
                        clone_js(ctx, elem, depth + 1)
                    };
                    qjs::JS_FreeValue(ctx, elem);
                    if qjs::JS_IsException(cloned) {
                        qjs::JS_FreeValue(ctx, out);
                        return qjs::JS_EXCEPTION;
                    }
                    if qjs::JS_DefinePropertyValueUint32(
                        ctx,
                        out,
                        i,
                        cloned,
                        qjs::JS_PROP_C_W_E as i32,
                    ) < 0
                    {
                        qjs::JS_FreeValue(ctx, out);
                        return qjs::JS_EXCEPTION;
                    }
                }
                return out;
            }
            let out = qjs::JS_NewObject(ctx);
            if qjs::JS_IsException(out) {
                return qjs::JS_EXCEPTION;
            }
            let mut tab: *mut qjs::JSPropertyEnum = std::ptr::null_mut();
            let mut len = 0_u32;
            let flags = (qjs::JS_GPN_STRING_MASK | qjs::JS_GPN_ENUM_ONLY) as i32;
            if qjs::JS_GetOwnPropertyNames(ctx, &mut tab, &mut len, val, flags) < 0 {
                qjs::JS_FreeValue(ctx, out);
                return qjs::JS_EXCEPTION;
            }
            let free_tab = |tab: *mut qjs::JSPropertyEnum, len: u32| {
                if !tab.is_null() {
                    for j in 0..len {
                        qjs::JS_FreeAtom(ctx, (*tab.add(j as usize)).atom);
                    }
                    qjs::js_free(ctx, tab.cast());
                }
            };
            for i in 0..len {
                let atom = (*tab.add(i as usize)).atom;
                let prop = qjs::JS_GetProperty(ctx, val, atom);
                if qjs::JS_IsException(prop) {
                    free_tab(tab, len);
                    qjs::JS_FreeValue(ctx, out);
                    return qjs::JS_EXCEPTION;
                }
                let prop_tag = qjs::JS_VALUE_GET_NORM_TAG(prop);
                if prop_tag == qjs::JS_TAG_UNDEFINED
                    || prop_tag == qjs::JS_TAG_SYMBOL
                    || qjs::JS_IsFunction(ctx, prop)
                {
                    qjs::JS_FreeValue(ctx, prop);
                    continue;
                }
                let cloned = clone_js(ctx, prop, depth + 1);
                qjs::JS_FreeValue(ctx, prop);
                if qjs::JS_IsException(cloned) {
                    free_tab(tab, len);
                    qjs::JS_FreeValue(ctx, out);
                    return qjs::JS_EXCEPTION;
                }
                if qjs::JS_DefinePropertyValue(ctx, out, atom, cloned, qjs::JS_PROP_C_W_E as i32)
                    < 0
                {
                    free_tab(tab, len);
                    qjs::JS_FreeValue(ctx, out);
                    return qjs::JS_EXCEPTION;
                }
            }
            free_tab(tab, len);
            out
        }
        _ => qjs::JS_UNDEFINED,
    }
}

unsafe extern "C" fn native_structured_clone(
    ctx: *mut qjs::JSContext,
    _this: qjs::JSValue,
    argc: std::ffi::c_int,
    argv: *mut qjs::JSValue,
) -> qjs::JSValue {
    if argc < 1 {
        return qjs::JS_UNDEFINED;
    }
    clone_js(ctx, *argv, 0)
}

fn install_structured_clone(ctx: &Ctx) -> rquickjs::Result<()> {
    let raw = ctx.as_raw().as_ptr();
    unsafe {
        let global = qjs::JS_GetGlobalObject(raw);
        let func = qjs::JS_NewCFunction2(
            raw,
            Some(native_structured_clone),
            c"structuredClone".as_ptr(),
            1,
            qjs::JSCFunctionEnum_JS_CFUNC_generic,
            0,
        );
        let rc = qjs::JS_SetPropertyStr(raw, global, c"structuredClone".as_ptr(), func);
        qjs::JS_FreeValue(raw, global);
        if rc < 0 {
            return Err(Error::Exception);
        }
    }
    Ok(())
}
const KEPT: usize = 8;
const FLAGS: i32 = (qjs::JS_EVAL_TYPE_GLOBAL | qjs::JS_EVAL_FLAG_STRICT) as i32;
const TIMEOUT: Duration = Duration::from_secs(if cfg!(test) { 10 } else { 2 });

type Key = (usize, usize, &'static str, Option<String>);
type Res<T> = std::result::Result<T, CallError>;
type Tx = mpsc::SyncSender<Res<String>>;
type Req = (Key, &'static str, Option<Arc<str>>, String, Duration);
type Pool = (Mutex<(VecDeque<(Req, Tx)>, usize, usize)>, Condvar);

#[derive(Debug)]
pub(super) enum CallError {
    Deadline,
    Js(bool, String),
    Host(String),
}
impl From<Error> for CallError {
    fn from(e: Error) -> Self {
        Self::Host(e.to_string())
    }
}
fn now_us() -> u64 {
    static EPOCH: OnceLock<Instant> = OnceLock::new();
    EPOCH.get_or_init(Instant::now).elapsed().as_micros().max(1) as u64
}
pub(super) struct Sandbox {
    pub(super) context: Context,
    runtime: Runtime,
    deadline_us: Arc<AtomicU64>,
    interrupted: Arc<AtomicBool>,
}
impl Sandbox {
    pub(super) fn new() -> rquickjs::Result<Self> {
        let runtime = Runtime::new()?;
        runtime.set_memory_limit(96 * 1024 * 1024);
        runtime.set_max_stack_size(1024 * 1024);
        let at = now_us().saturating_add(TIMEOUT.as_micros() as u64);
        let deadline_us = Arc::new(AtomicU64::new(at));
        let interrupted = Arc::new(AtomicBool::new(false));
        let (limit, flag) = (deadline_us.clone(), interrupted.clone());
        runtime.set_interrupt_handler(Some(Box::new(move || {
            let cut = limit.load(Ordering::Relaxed);
            let expired = cut != 0 && now_us() > cut;
            if expired {
                flag.store(true, Ordering::Relaxed);
            }
            expired
        })));
        let context = Context::full(&runtime)?;
        context.with(|ctx| {
            install_structured_clone(&ctx)?;
            ctx.eval::<(), _>(PRELUDE)
        })?;
        Ok(Self {
            context,
            runtime,
            deadline_us,
            interrupted,
        })
    }
    fn timed<T>(&self, t: Duration, f: impl FnOnce(&Ctx) -> Res<T>) -> Res<T> {
        self.interrupted.store(false, Ordering::Release);
        let at = now_us().saturating_add(t.as_micros().max(1) as u64);
        self.deadline_us.store(at, Ordering::Release);
        let res = self.context.with(|ctx| f(&ctx));
        self.deadline_us.store(0, Ordering::Release);
        res
    }
    fn map_err(&self, ctx: &Ctx, e: Error, load: bool) -> CallError {
        if self.interrupted.load(Ordering::Relaxed) {
            CallError::Deadline
        } else {
            CallError::Js(load, format!("{e}: {:?}", ctx.catch()))
        }
    }
}
fn run_req(slots: &mut VecDeque<(Key, Sandbox, u32)>, req: Req) -> Res<String> {
    let (key, src, content, input, t) = req;
    let started = Instant::now();
    let (key, sb, calls) = match slots.iter().position(|s| s.0 == key) {
        Some(i) => slots.remove(i).expect("warm slot"),
        None => {
            let sb = Sandbox::new()?;
            sb.timed(t, |ctx| {
                if let Some(c) = content.as_deref() {
                    let v = ctx.json_parse(c)?;
                    ctx.globals().set("cardContent", v)?;
                }
                run(ctx, src).map_err(|e| sb.map_err(ctx, e, true))
            })?;
            (key, sb, 0)
        }
    };
    let left = t.saturating_sub(started.elapsed());
    let out = if left.is_zero() {
        Err(CallError::Deadline)
    } else {
        sb.timed(left, |ctx| {
            let f: Function = ctx.globals().get(key.2)?;
            f.call((input.as_str(),))
                .map_err(|e| sb.map_err(ctx, e, false))
        })
    };
    let mem = sb.runtime.memory_usage().malloc_size;
    if out.is_ok()
        && !sb.interrupted.load(Ordering::Relaxed)
        && calls < 63
        && mem <= 48 * 1024 * 1024
        && !sb.runtime.is_job_pending()
    {
        if slots.len() >= 2 {
            slots.pop_front();
        }
        slots.push_back((key, sb, calls + 1));
    }
    out
}
fn worker(pool: &'static Pool) {
    let mut slots = VecDeque::with_capacity(2);
    loop {
        let mut s = pool.0.lock().unwrap_or_else(|e| e.into_inner());
        while s.0.is_empty() {
            s.1 += 1;
            s = pool.1.wait(s).unwrap_or_else(|e| e.into_inner());
            s.1 -= 1;
        }
        let (req, tx) = s.0.pop_front().expect("queued job");
        drop(s);
        let r = catch_unwind(AssertUnwindSafe(|| run_req(&mut slots, req)))
            .unwrap_or_else(|_| Err(CallError::Host("worker panicked".into())));
        let _ = tx.send(r);
    }
}
#[cfg(not(test))]
fn timeout() -> Duration {
    TIMEOUT
}
#[cfg(test)]
thread_local! {
    pub(super) static TEST_TIMEOUT: std::cell::Cell<Option<Duration>> =
        const { std::cell::Cell::new(None) };
}
#[cfg(test)]
fn timeout() -> Duration {
    TEST_TIMEOUT.with(std::cell::Cell::get).unwrap_or(TIMEOUT)
}

pub(super) fn call(
    src: &'static str,
    pack: Option<(String, Arc<str>)>,
    entry: &'static str,
    input: String,
    t: Option<Duration>,
) -> Res<String> {
    let t = t.unwrap_or_else(timeout);
    let (id, content) = pack.map_or((None, None), |(p, c)| (Some(p), Some(c)));
    let req = (
        (src.as_ptr() as usize, src.len(), entry, id),
        src,
        content,
        input,
        t,
    );
    #[cfg(test)]
    if PLAIN.with(std::cell::Cell::get) {
        return run_req(&mut VecDeque::new(), req);
    }
    static POOL: OnceLock<Pool> = OnceLock::new();
    let pool = POOL.get_or_init(|| (Mutex::new((VecDeque::new(), 0, 0)), Condvar::new()));
    let (tx, rx) = mpsc::sync_channel(1);
    let mut s = pool.0.lock().unwrap_or_else(|e| e.into_inner());
    s.0.push_back((req, tx));
    if s.0.len() > s.1 && s.2 < 4 {
        s.2 += 1;
        if std::thread::Builder::new()
            .stack_size(4 * 1024 * 1024)
            .spawn(move || worker(pool))
            .is_err()
        {
            s.2 -= 1;
            if s.2 == 0 {
                s.0.pop_back();
                return Err(CallError::Host("spawn failed".into()));
            }
        }
    }
    if s.1 > 0 {
        pool.1.notify_one();
    }
    drop(s);
    rx.recv()
        .map_err(|_| CallError::Host("worker closed".into()))?
}

type Kept = Mutex<VecDeque<(usize, usize, Arc<[u8]>)>>;
fn compiled() -> &'static Kept {
    static COMPILED: OnceLock<Kept> = OnceLock::new();
    COMPILED.get_or_init(Default::default)
}

pub(super) fn run(ctx: &Ctx, source: &'static str) -> rquickjs::Result<()> {
    #[cfg(test)]
    if PLAIN.with(std::cell::Cell::get) {
        return ctx.eval(source);
    }
    let bytes = bytecode(ctx, source)?;
    let raw = ctx.as_raw().as_ptr();
    unsafe {
        let function = qjs::JS_ReadObject(
            raw,
            bytes.as_ptr(),
            bytes.len() as _,
            qjs::JS_READ_OBJ_BYTECODE as i32,
        );
        if qjs::JS_IsException(function) {
            return Err(Error::Exception);
        }
        let value = qjs::JS_EvalFunction(raw, function);
        if qjs::JS_IsException(value) {
            return Err(Error::Exception);
        }
        qjs::JS_FreeValue(raw, value);
    }
    Ok(())
}

fn bytecode(ctx: &Ctx, source: &'static str) -> rquickjs::Result<Arc<[u8]>> {
    let key = (source.as_ptr() as usize, source.len());
    let mut kept = compiled().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(index) = kept.iter().position(|(a, b, _)| (*a, *b) == key) {
        let entry = kept.remove(index).expect("a kept entry");
        let bytes = entry.2.clone();
        kept.push_back(entry);
        return Ok(bytes);
    }
    drop(kept);
    let text = CString::new(source)?;
    let raw = ctx.as_raw().as_ptr();
    let bytes: Arc<[u8]> = unsafe {
        let flags = FLAGS | qjs::JS_EVAL_FLAG_COMPILE_ONLY as i32;
        let name = c"eval_script".as_ptr();
        let function = qjs::JS_Eval(raw, text.as_ptr(), source.len() as _, name, flags);
        if qjs::JS_IsException(function) {
            return Err(Error::Exception);
        }
        let mut size = 0;
        let flags = qjs::JS_WRITE_OBJ_BYTECODE as i32;
        let buffer = qjs::JS_WriteObject(raw, &mut size, function, flags);
        qjs::JS_FreeValue(raw, function);
        if buffer.is_null() {
            return Err(Error::Exception);
        }
        let bytes = std::slice::from_raw_parts(buffer, size as usize).into();
        qjs::js_free(raw, buffer.cast());
        bytes
    };
    let mut kept = compiled().lock().unwrap_or_else(|e| e.into_inner());
    if !kept.iter().any(|(a, b, _)| (*a, *b) == key) {
        if kept.len() >= KEPT {
            kept.pop_front();
        }
        kept.push_back((key.0, key.1, bytes.clone()));
    }
    Ok(bytes)
}

#[cfg(test)]
thread_local! {
    static PLAIN: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}
#[cfg(test)]
pub(super) fn plain<T>(body: impl FnOnce() -> T) -> T {
    PLAIN.with(|plain| plain.set(true));
    let out = body();
    PLAIN.with(|plain| plain.set(false));
    out
}
#[cfg(test)]
pub(super) fn kept(source: &'static str) -> Option<Arc<[u8]>> {
    let key = (source.as_ptr() as usize, source.len());
    let kept = compiled().lock().unwrap();
    let found = kept.iter().find(|(a, b, _)| (*a, *b) == key);
    found.map(|entry| entry.2.clone())
}
