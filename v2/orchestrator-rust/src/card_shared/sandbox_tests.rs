use super::{content, engine, js_bridge_tests::played_save, narrator, sandbox};
use serde_json::{json, Value};
use std::time::Duration;

fn requests(version: &str, busy: &Value) -> Vec<String> {
    let seat = |op: &str| json!({"op":op,"world":busy,"actor":"vale","claimed":["vale"],"present":["vale"]});
    let mut out = vec![json!({"op":"create","seed":7}), json!({"op":"nonsense"})];
    if version == engine::version() {
        let view = engine::reduce(seat("view")).unwrap();
        let mut play = seat("play");
        play["action"] = view["actions"][0].clone();
        out.extend([
            seat("view"),
            play,
            seat("join"),
            json!({"op":"view","world":{}}),
        ]);
    } else {
        out.push(seat("validate"));
    }
    out.iter().map(Value::to_string).collect()
}

#[test]
fn cached_bytecode_answers_byte_for_byte_like_a_fresh_parse_across_interleaved_worlds() {
    let busy: Value =
        serde_json::from_str(&played_save("test/helpers/long-play.mjs", "busyDusk()")).unwrap();
    let pack = content::text(content::current()).unwrap();
    let versions = [engine::version().to_string()];
    let cases: Vec<(&str, &'static str, String)> = versions
        .iter()
        .flat_map(|v| {
            let source = engine::source(v).unwrap();
            requests(v, &busy)
                .into_iter()
                .map(move |r| (v.as_str(), source, r))
        })
        .collect();
    let call = |(v, s, r): &(&str, &'static str, String)| engine::call_rules(v, s, &pack, r);
    let fresh: Vec<_> = sandbox::plain(|| cases.iter().map(call).collect());
    let own = |world: &Value| narrator::own(world, &["vale".into()]).map(|v| v.to_string());
    let told = sandbox::plain(|| own(&busy));
    assert!(told.is_ok());
    for round in 0..2 {
        for (index, case) in cases.iter().enumerate().rev().skip(round).step_by(2) {
            assert_eq!(call(case), fresh[index], "{} {}", case.0, &case.2[..60]);
            assert_eq!(own(&busy), told, "narrator after {}", case.0);
        }
        for (index, case) in cases.iter().enumerate() {
            assert_eq!(call(case), fresh[index], "{} {}", case.0, &case.2[..60]);
        }
    }
    for version in &versions {
        assert!(sandbox::kept(engine::source(version).unwrap()).is_some());
    }
}

const PROBE: &str = "let stack = ''; cardShared({ toString() { stack = new Error('probe').stack; return '{}'; } }); const seen = [typeof globalThis.leaked, stack, String(cardShared)].join('|'); globalThis.leaked = Array.prototype.leaked = 1; seen";
fn load(source: &'static str, pack: &str, probe: &str) -> String {
    let sandbox = sandbox::Sandbox::new().unwrap();
    sandbox.context.with(|ctx| {
        let content = ctx.json_parse(pack).unwrap();
        ctx.globals().set("cardContent", content).unwrap();
        sandbox::run(&ctx, source).unwrap();
        ctx.eval::<String, _>(probe).unwrap()
    })
}

#[test]
fn each_request_starts_from_a_clean_context_with_the_same_stacks_and_sources() {
    let source = engine::source(engine::version()).unwrap();
    let pack = content::text(content::current()).unwrap();
    let fresh = sandbox::plain(|| load(source, &pack, PROBE));
    assert!(fresh.starts_with("undefined|") && fresh.contains("eval_script:"));
    assert_eq!(load(source, &pack, PROBE), fresh);
    assert_eq!(load(source, &pack, PROBE), fresh);
    let kept = sandbox::kept(source).unwrap();
    load(source, &pack, "''");
    assert!(std::sync::Arc::ptr_eq(
        &kept,
        &sandbox::kept(source).unwrap()
    ));
}

#[test]
fn loading_the_rules_from_bytecode_matches_parsing_them() {
    let source = engine::source(engine::version()).unwrap();
    let pack = content::text(content::current()).unwrap();
    let cached = load(source, &pack, "''");
    let bytes = sandbox::kept(source).expect("bytecode cached");
    assert!(!bytes.is_empty());
    let parsed = sandbox::plain(|| load(source, &pack, "''"));
    assert_eq!(cached, parsed);
    assert!(std::sync::Arc::ptr_eq(
        &bytes,
        &sandbox::kept(source).unwrap()
    ));
}

#[test]
fn warm_pool_reuses_runtimes_evicts_on_fault_and_matches_cold() {
    const REUSE: &str = "let n = 0; globalThis.reuseTest = () => String(++n);";
    const DIRTY: &str = "let d = false; globalThis.dirtyTest = (x) => { if (d) return 'LEAK'; if (x === 'hang') { d = true; while (true) {} } if (x === 'err') { d = true; throw new Error('x'); } return 'ok'; };";
    let run = |s, e, i: &str, t| sandbox::call(s, None, e, i.into(), t);
    let seen: Vec<_> = (0..8)
        .map(|_| run(REUSE, "reuseTest", "", None).unwrap())
        .collect();
    assert!(seen.iter().any(|c| c == "2"), "expected reuse: {seen:?}");
    let hit = run(DIRTY, "dirtyTest", "hang", Some(Duration::from_millis(10)));
    assert!(matches!(hit, Err(sandbox::CallError::Deadline)));
    let err = run(DIRTY, "dirtyTest", "err", None);
    assert!(matches!(err, Err(sandbox::CallError::Js(false, _))));
    assert!((0..8).all(|_| run(DIRTY, "dirtyTest", "ok", None).unwrap() == "ok"));
    let w = engine::reduce(json!({"op":"create","seed":7})).unwrap()["world"].clone();
    let req = json!({"op":"view","world":w,"actor":"vale","claimed":["vale"],"present":["vale"]});
    let v = engine::version();
    let src = engine::source(v).unwrap();
    let (pack, input) = (content::text(content::current()).unwrap(), req.to_string());
    let cold = sandbox::plain(|| engine::call_rules(v, src, &pack, &input)).unwrap();
    let _ = engine::call_rules(v, src, &pack, &input).unwrap();
    assert_eq!(engine::call_rules(v, src, &pack, &input).unwrap(), cold);
}

#[test]
fn native_structured_clone_matches_json_roundtrip_and_detaches_mutation() {
    let busy: Value =
        serde_json::from_str(&played_save("test/helpers/long-play.mjs", "busyDusk()")).unwrap();
    let busy_json = busy.to_string();
    let sb = sandbox::Sandbox::new().unwrap();
    sb.context.with(|ctx| {
        let parsed = ctx.json_parse(busy_json.as_str()).unwrap();
        ctx.globals().set("busy", parsed).unwrap();
        let script = r#"
            const nativeClone = structuredClone(busy);
            const jsonClone = JSON.parse(JSON.stringify(busy));
            if (JSON.stringify(nativeClone) !== JSON.stringify(jsonClone))
                throw new Error("busy world mismatch");
            nativeClone.turn = -999;
            nativeClone.log.push({ seq: -1 });
            if (busy.turn === -999 || busy.log.length === nativeClone.log.length)
                throw new Error("clone mutated source");

            const edge = {
                a: 1,
                b: -0,
                c: NaN,
                d: Infinity,
                e: -Infinity,
                f: undefined,
                g: null,
                h: [1, undefined, () => {}, Symbol("x"), { nested: undefined, ok: "hi" }],
                fn: () => 42,
                sym: Symbol("s"),
                emptyObj: {},
                emptyArr: [],
            };
            const ec = structuredClone(edge);
            const ej = JSON.parse(JSON.stringify(edge));
            if (JSON.stringify(ec) !== JSON.stringify(ej))
                throw new Error("edge mismatch: " + JSON.stringify(ec) + " vs " + JSON.stringify(ej));
            if ("f" in ec || "fn" in ec || "sym" in ec || "nested" in ec.h[4])
                throw new Error("undefined/function/symbol key survived");
            if (Object.is(ec.b, -0))
                throw new Error("-0 not normalized");

            const cyc = {};
            cyc.self = cyc;
            let threw = false;
            try { structuredClone(cyc); } catch (e) { threw = e instanceof RangeError; }
            if (!threw) throw new Error("cyclic object did not throw RangeError");

            "ok";
        "#;
        let out: String = ctx.eval(script).unwrap();
        assert_eq!(out, "ok");
    });
}
