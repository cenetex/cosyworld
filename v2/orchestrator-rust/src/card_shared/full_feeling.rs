use super::{db, sql_error, store, turn, writer, Result, Work};
use crate::routes::card_game::narrative::shared_feelings;
use crate::AppState;
use rusqlite::{params, TransactionBehavior};
use serde_json::Value;

pub(super) type Pick = (String, String, Value);

pub(super) fn spawn(state: AppState, world: String, work: &Work, lines: Value) {
    let Ok((config, _)) = super::super::full_speech::story(&state) else {
        return;
    };
    let (scene, play) = (work.context["context"].clone(), work.id.clone());
    let actor = super::actor_id(work.actor);
    tokio::spawn(async move {
        let picks = shared_feelings(&config, &scene, actor, &lines).await;
        if picks.is_empty() {
            return;
        }
        let kept = tokio::task::spawn_blocking(move || keep(&state, &world, &play, &picks)).await;
        if !matches!(kept, Ok(Ok(()))) {
            tracing::warn!(
                feature = "card_feeling",
                "shared card feelings were not kept"
            );
        }
    });
}

pub(super) fn keep(state: &AppState, world: &str, play: &str, picks: &[Pick]) -> Result<()> {
    let mut c = db(state)?;
    store::schema(&c)?;
    let gate = writer(state);
    let _turn = turn(&gate);
    let tx = c
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(sql_error)?;
    let content: String = tx
        .query_row(
            "SELECT content FROM card_full_scenes WHERE world=? AND play=?",
            params![world, play],
            |r| r.get(0),
        )
        .map_err(sql_error)?;
    let mut scene: Value = serde_json::from_str(&content).map_err(sql_error)?;
    for line in scene["lines"].as_array_mut().into_iter().flatten() {
        let pick = picks
            .iter()
            .find(|(id, text, _)| line["actorId"] == **id && line["text"] == **text);
        if let Some((_, _, pick)) = pick {
            line["feeling"] = pick.clone();
        }
    }
    tx.execute(
        "UPDATE card_full_scenes SET content=? WHERE world=? AND play=?",
        params![scene.to_string(), world, play],
    )
    .map_err(sql_error)?;
    tx.commit().map_err(sql_error)
}

#[cfg(test)]
#[path = "full_feeling_tests.rs"]
mod tests;
