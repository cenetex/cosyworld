use super::super::{channel, custody, grounding, mentions, name, observations, Context, Entity};

pub(in super::super) fn paths(context: &Context, entity: &Entity) -> Option<Vec<String>> {
    if context.location != "station"
        || context.channel
        || !entity.senses.is_empty()
        || context.outcome.as_ref()?.card.kind != "talk"
        || !context.speakers.contains(&entity.id)
    {
        return None;
    }
    let station = context.entities.iter().find(|e| e.id == context.location)?;
    let visible = station
        .facts
        .iter()
        .find_map(|f| f.strip_prefix("Paths visible now: "))?;
    let exits = channel::forest_data()["places"][&context.location]["exits"].as_array()?;
    Some(
        exits
            .iter()
            .filter_map(|id| id.as_str())
            .filter(|id| {
                !context
                    .concealed
                    .iter()
                    .chain(&context.covered)
                    .any(|hidden| hidden == id)
            })
            .map(name)
            .filter(|place| {
                visible
                    .trim_end_matches('.')
                    .split(", ")
                    .any(|p| p == place)
            })
            .collect(),
    )
}

pub(super) fn focus(context: &Context, entity: &Entity, other: &str) -> String {
    let id = entity.id.as_str();
    let ready = observations::fuel_satisfied(context, id)
        && observations::light_plan(context, id).is_some();
    let routes = paths(context, entity);
    if !ready && routes.is_none() {
        return String::new();
    }
    let mut direction = match &routes {
        Some(ways) if !ways.is_empty() => format!(
            "The only visible paths lead to {}. ",
            super::person::list(ways)
        ),
        Some(_) => "No route is in sight. ".into(),
        None => String::new(),
    };
    let owns = super::already_have(context, entity, "lamp");
    let asked = grounding::acting_avatar(context) != id;
    let wants = entity.desire.as_ref().is_some_and(|d| d.lit == Some(true));
    let prior = context.conversation.iter().any(|l| l.actor_id == id);
    let intent = match (asked,owns,wants) {
        (true,true,true) => "Decide what you want to do now that you have the lamp. ",
        (true,false,true) => "Keep your wish for light in mind. Say what you need from this person. ",
        (true,_,_) => "Answer from your own plans. ",
        (false,_,_) if custody::visible_holder(context,id,"lamp")==Some(other) =>
            "Your companion has the lamp now. Ask how you can help or what they plan to do with it. ",
        (false,true,_) if !prior => "Find out whether your companion wants to carry the lamp or needs your company. ",
        (false,true,_) if custody::hand_item(context,id)!=Some("lamp") =>
            "The lamp is put away. Ask who should carry it. ",
        (false,_,_) => "Take the last decision forward. Ask about the next step or offer your help. ",
    };
    direction.push_str(intent);
    direction
}

pub(in super::super) fn unsupported(context: &Context, entity: &Entity, text: &str) -> bool {
    let Some(routes) = paths(context, entity) else {
        return false;
    };
    let lower = text.to_lowercase().replace('’', "'");
    let words: Vec<_> = lower
        .split(|c: char| !c.is_alphabetic())
        .filter(|s| !s.is_empty())
        .collect();
    let known = |noun: &str| {
        routes
            .iter()
            .any(|place| mentions(&place.to_lowercase(), noun))
            || context
                .entities
                .iter()
                .any(|e| mentions(&name(&e.id).to_lowercase(), noun))
    };
    if words.windows(3).any(|w| {
        matches!(
            w[0],
            "to" | "toward" | "towards" | "through" | "past" | "at" | "into" | "from" | "across"
        ) && w[1] == "the"
            && !known(w[2])
            && !matches!(
                w[2],
                "dark"
                    | "light"
                    | "other"
                    | "same"
                    | "next"
                    | "two"
                    | "end"
                    | "way"
                    | "path"
                    | "first"
                    | "last"
                    | "moment"
            )
    }) {
        return true;
    }
    if !observations::fuel_satisfied(context, &entity.id)
        || observations::light_plan(context, &entity.id).is_none()
    {
        return false;
    }
    let opener = grounding::acting_avatar(context) == entity.id;
    if opener
        && !text.contains('?')
        && !lower.contains("let's")
        && !lower.contains("i'll ")
        && !lower.contains("i can ")
        && !lower.contains("i could ")
    {
        return true;
    }
    false
}

#[cfg(test)]
mod tests {
    use super::super::super::tests::{context, solo_departure};
    use super::*;

    #[test]
    fn travel_stays_on_visible_exits() {
        let mut c = context();
        c.outcome = Some(solo_departure());
        let card = &mut c.outcome.as_mut().unwrap().card;
        card.kind = "talk".into();
        card.target = Some("moth".into());
        let station = c.entities.iter_mut().find(|e| e.id == "station").unwrap();
        station.facts =
            vec!["Paths visible now: Black pond, Behind the Station, Imaginary City.".into()];
        let vale = &c.entities[0];
        assert_eq!(
            paths(&c, vale).unwrap(),
            ["Black pond", "Behind the Station"]
        );
        assert!(unsupported(
            &c,
            vale,
            "Should we head to the lighthouse now?"
        ));
        assert!(unsupported(
            &c,
            vale,
            "Will you walk with me to the ferry dock?"
        ));
        assert!(!unsupported(
            &c,
            vale,
            "Could you carry the lamp to the pond?"
        ));
        c.concealed.push("pond".into());
        assert_eq!(paths(&c, &c.entities[0]).unwrap(), ["Behind the Station"]);
        c.entities[0].senses.push("blind".into());
        assert!(paths(&c, &c.entities[0]).is_none());
    }
}
