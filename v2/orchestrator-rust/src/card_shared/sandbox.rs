//! A fresh runtime per request; only each leaked `'static` bundle's bytecode (keyed by address) is reused.
use rquickjs::{qjs, Context, Ctx, Error, Runtime};
use std::{
    collections::VecDeque,
    ffi::CString,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex, OnceLock,
    },
    time::{Duration, Instant},
};

const PRELUDE: &str = "globalThis.structuredClone = value => JSON.parse(JSON.stringify(value)); globalThis.Date = undefined; Math.random = () => { throw new Error('Randomness must come from the saved world.'); };";
const KEPT: usize = 8;
const FLAGS: i32 = (qjs::JS_EVAL_TYPE_GLOBAL | qjs::JS_EVAL_FLAG_STRICT) as i32;

pub(super) struct Sandbox {
    pub(super) context: Context,
    interrupted: Arc<AtomicBool>,
}
impl Sandbox {
    pub(super) fn new() -> rquickjs::Result<Self> {
        let runtime = Runtime::new()?;
        runtime.set_memory_limit(96 * 1024 * 1024);
        runtime.set_max_stack_size(1024 * 1024);
        let deadline = Instant::now() + Duration::from_secs(if cfg!(test) { 10 } else { 2 });
        let interrupted = Arc::new(AtomicBool::new(false));
        let flag = interrupted.clone();
        runtime.set_interrupt_handler(Some(Box::new(move || {
            let expired = Instant::now() > deadline;
            if expired {
                flag.store(true, Ordering::Relaxed);
            }
            expired
        })));
        let context = Context::full(&runtime)?;
        context.with(|ctx| ctx.eval::<(), _>(PRELUDE))?;
        Ok(Self {
            context,
            interrupted,
        })
    }
    pub(super) fn interrupted(&self) -> bool {
        self.interrupted.load(Ordering::Relaxed)
    }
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
