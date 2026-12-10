use serde_json::Value;

pub(crate) fn quest_level(arcana: &Value) -> Option<u64> {
    let quests = arcana["questCount"].as_u64()?;
    (0..=21)
        .rev()
        .find(|level| level * (level + 1) / 2 <= quests)
}
