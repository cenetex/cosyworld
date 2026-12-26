use super::outcome::outcome_fault;
use super::scene::DREAMS;
use super::*;

#[cfg(test)]
pub(super) fn valid(context: &Context) -> bool {
    fault(context, false).is_none()
}

pub(super) fn first_fault(checks: &[(&'static str, &dyn Fn() -> bool)]) -> Option<&'static str> {
    checks
        .iter()
        .find(|(_, sound)| !sound())
        .map(|(name, _)| *name)
}

pub(super) fn fault(context: &Context, private: bool) -> Option<&'static str> {
    let ids: BTreeSet<_> = context.entities.iter().map(|e| e.id.as_str()).collect();
    first_fault(&[
        ("turn", &|| {
            context.turn <= context.revision && context.revision <= 9_007_199_254_740_991
        }),
        ("action", &|| {
            context
                .action
                .as_ref()
                .is_none_or(|text| bounded(text, 650))
        }),
        ("location", &|| {
            kind(&context.location, "location") && ids.contains(context.location.as_str())
        }),
        ("cast", &|| {
            (1..=8).contains(&context.entities.len()) && ids.len() == context.entities.len()
        }),
        ("covered", &|| {
            context.covered.iter().all(|id| ids.contains(id.as_str()))
                && knowledge::valid_concealed(&context.concealed)
        }),
        ("elysium", &|| elysium::valid_coordinates(context)),
        ("observations", &|| observations::valid(context)),
        ("knowledge", &|| knowledge::valid(context)),
        ("occasion", &|| {
            context
                .occasion
                .as_deref()
                .is_none_or(|name| voice_metrics::occasion_label(name).is_some())
        }),
        ("events", &|| {
            context.events.len() <= 8 && context.events.iter().all(|text| bounded(text, 650))
        }),
        ("conversation", &|| {
            let limit = if context
                .outcome
                .as_ref()
                .is_some_and(|o| o.card.kind == "talk")
            {
                16
            } else {
                conversation::CHAT_LINES
            };
            context.conversation.len() <= limit
                && context.conversation.iter().all(|line| {
                    kind(&line.actor_id, "avatar")
                        && bounded(&line.text, 400)
                        && line.witnesses.as_ref().is_none_or(|ids| {
                            ids.len() <= 64 && ids.iter().all(|id| kind(id, "avatar"))
                        })
                })
        }),
        ("speakers", &|| {
            context.speakers.len() <= 3
                && (!context.speakers.is_empty()
                    || context.scenery
                    || context.focus.is_some()
                    || (private && !context.residents.is_empty()))
                && context.speakers.iter().collect::<BTreeSet<_>>().len() == context.speakers.len()
                && context
                    .speakers
                    .iter()
                    .all(|id| kind(id, "avatar") && ids.contains(id.as_str()))
        }),
        ("residents", &|| reflections::valid_residents(context, &ids)),
        ("focus", &|| {
            context
                .focus
                .as_ref()
                .is_none_or(|id| kind(id, "item") && ids.contains(id.as_str()))
        }),
        ("rest", &|| {
            context
                .resting
                .as_ref()
                .is_none_or(|id| context.speakers.first() == Some(id))
                && context
                    .rest
                    .as_deref()
                    .is_none_or(|rest| rest == "long" && context.resting.is_some())
                && context.dream.as_deref().is_none_or(|dream| {
                    DREAMS.contains(&dream) && context.rest.as_deref() == Some("long")
                })
        }),
    ])
    .or_else(|| context.outcome.as_ref().and_then(outcome_fault))
    .or_else(|| {
        context
            .entities
            .iter()
            .find_map(|e| entity_fault(context, e))
    })
}

fn entity_fault(context: &Context, e: &Entity) -> Option<&'static str> {
    first_fault(&[
        ("entity_id", &|| profiles().get(&e.id).is_some()),
        ("entity_poem", &|| {
            recital::valid(&e.id, e.poem.as_ref(), context.turn)
        }),
        ("entity_facts", &|| {
            e.facts.len() <= 16 && e.facts.iter().all(|s| bounded(s, 240))
        }),
        ("entity_place_evidence", &|| {
            e.place_evidence.as_ref().is_none_or(|deeds| {
                kind(&e.id, "avatar")
                    && deeds.len() <= 8
                    && deeds.iter().all(|d| bounded(d, 400))
                    && deeds.join("\n").chars().count() <= 1200
            })
        }),
        ("entity_between", &|| between::valid(context, e)),
        ("entity_senses", &|| senses::valid(e)),
        ("entity_seed", &|| senses::seed_valid(e)),
        ("entity_perception", &|| {
            e.perception
                .as_ref()
                .is_none_or(|p| kind(&e.id, "avatar") && perception::valid(context, p))
        }),
        ("entity_recall", &|| {
            e.recall
                .as_ref()
                .is_none_or(|r| kind(&e.id, "avatar") && recall::valid(context, &e.id, r))
        }),
        ("entity_previous", &|| {
            e.previous.as_ref().is_none_or(|s| bounded(s, 400))
        }),
        ("entity_inner_life", &|| {
            e.inner_life.as_ref().is_none_or(|life| {
                kind(&e.id, "avatar")
                    && life.persona.as_ref().is_none_or(|text| bounded(text, 600))
                    && [&life.thoughts, &life.dreams].iter().all(|moments| {
                        moments.len() <= 4
                            && moments.iter().enumerate().all(|(index, m)| {
                                m.turn <= context.turn
                                    && bounded(&m.text, 400)
                                    && (index == 0 || moments[index - 1].turn < m.turn)
                            })
                    })
            })
        }),
        ("entity_memories", &|| {
            e.memories.len() <= 8
                && e.memories.iter().all(|m| {
                    m.turn <= context.turn
                        && m.seq
                            .is_none_or(|seq| seq > 0 && seq <= 9_007_199_254_740_991)
                        && ["event", "expression"].contains(&m.kind.as_str())
                        && bounded(&m.text, 650)
                })
        }),
        ("entity_desire", &|| {
            if kind(&e.id, "avatar") {
                e.desire.as_ref().is_some_and(|d| {
                    d.items.len() <= 3
                        && (d.lit.is_none()
                            || (d.items == ["lamp"]
                                && !context.concealed.contains(&d.items[0])
                                && !context.covered.contains(&d.items[0])))
                        && d.avatars.len() <= 2
                        && d.items.iter().all(|id| kind(id, "item"))
                        && d.avatars.iter().all(|id| kind(id, "avatar") && id != &e.id)
                        && d.location.as_ref().is_none_or(|id| kind(id, "location"))
                })
            } else {
                e.desire.is_none()
            }
        }),
    ])
}
