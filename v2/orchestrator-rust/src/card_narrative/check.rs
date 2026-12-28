use super::{
    answered, atmosphere, between, bounded, conversation, custody, dialogue_tag, expression,
    first_person, framing, grounding, idiolect, instruction, invents_item, kind, knowledge, known,
    name, observations, profiles, promise, recent_own_lines, recital, senses, speech, transcript,
    transcript_sections, waking, Context, Entity, Part, Section,
};
use std::{collections::BTreeSet, sync::OnceLock};

/// What a reply is checked against before it is published.
type DeliveryVerdict = (String, Vec<&'static str>, Option<&'static str>);

pub(super) struct Check<'a> {
    pub(super) expression: expression::Mode,
    context: &'a Context,
    entity: &'a Entity,
    part: Part,
    pub(super) limit: usize,
    pub(super) sentences: usize,
    known: BTreeSet<String>,
    /// The speaker's own view, line by line, without the talk it remembers.
    /// Saying a fact is speech; a reply that runs from one of these lines
    /// into the next reads the prompt back, as does a transcript label ("I
    /// remember:").
    brief: Vec<String>,
    labels: Vec<String>,
    /// The speaker's last three lines, from memory; never in the prompt.
    recent: Vec<String>,
    /// The line this reply answers, when there is one.
    answered: Option<String>,
    /// Everyone else's names, for a quoted reply's dialogue tags.
    speakers: Vec<String>,
    /// Other speakers' recent lines here: a six-word run from one is a
    /// parroted line ("Ships for Signal Jetty leave from ..."), not speech.
    others: Vec<String>,
    /// "Between us" lines: one said whole is a recital, not speech; using
    /// it in one's own words is not.
    recital: Vec<String>,
}

impl<'a> Check<'a> {
    pub(super) fn system_for_attempt<'s>(
        &self,
        system: &'s str,
        rejection: Option<&'static str>,
    ) -> std::borrow::Cow<'s, str> {
        if rejection.is_some() && kind(&self.entity.id, "location") {
            return format!("{system} Use six words. One concrete image. No characters.").into();
        }
        if rejection == Some("card subject") {
            return format!("{system} Stay with the current request. Leave other belongings out.")
                .into();
        }
        if self.part == Part::Line
            && !self.context.channel
            && rejection == Some("observable_state")
            && self
                .context
                .outcome
                .as_ref()
                .is_some_and(|o| o.card.kind != "talk")
        {
            let cue = if observations::lamp_full(self.context, &self.entity.id) {
                "The lamp is full. React to the exchange without inventing a fuel problem."
            } else {
                "React in a few words to what happened. Leave out predictions."
            };
            return format!("{system} {cue}").into();
        }
        if self.part != Part::Line
            || self.context.channel
            || self
                .context
                .outcome
                .as_ref()
                .is_none_or(|o| o.card.kind != "talk" && rejection != Some("custody"))
        {
            return system.into();
        }
        let cue = match rejection {
            Some("observable_state") if !self.context.no_fresh_opener && self.answered.is_some() =>
                "Answer in a few words with your own reaction. Leave out new objects and actions.",
            Some("observable_state") => "Use only your current observations. Leave unverified claims out.",
            Some("custody") => "Only describe what you can see. Possession alone says nothing about how it changed hands.",
            Some("refused gift") => "Keep what you are unwilling to give.",
            Some("talk narration") => "Say only your own spoken words.",
            Some("repeat") if self.context.no_fresh_opener => "Speak first about your own wish.",
            Some("repeat") if self.answered.is_some() || conversation::station_talk::pending_request(self.context,self.entity) => "Give your own answer. Add a fresh thought in a few words.",
            Some("repeat") => "React to them or what changed. Leave settled matters closed.",
            _ => return system.into(),
        };
        format!("{system} {cue}").into()
    }

    pub(super) fn temperature(&self, attempt: u8) -> f64 {
        let normal = super::route_policy::RoutePlan::temperature(self.part, attempt);
        if self.part == Part::Line
            && conversation::station_talk::paths(self.context, self.entity).is_some()
        {
            normal * 0.55
        } else {
            normal
        }
    }

    pub(super) fn new(context: &'a Context, entity: &'a Entity, part: Part) -> Self {
        let (limit, sentences) = if part == Part::Line && kind(&entity.id, "location") {
            (180, 1)
        } else {
            part.limits()
        };
        let own = name(&entity.id);
        let prompt: Vec<String> = transcript(context, entity, part)
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty() && !line.starts_with(&format!("{own}:")))
            .map(str::to_string)
            .collect();
        // Facts, scene, memories and talk are background the speaker may
        // say in its own words (#2016). Only the scaffold's labels and its
        // instructions about the reply are a read-back.
        let chatting = conversation::applies(context, entity, part);
        let labels = prompt
            .iter()
            .flat_map(|line| line.split(". "))
            .filter_map(|sentence| sentence.split_once(':'))
            .map(|(head, _)| head.trim())
            .filter(|head| !head.is_empty() && head.split_whitespace().count() <= 4)
            .map(|head| format!("{head}:"))
            .collect::<BTreeSet<_>>()
            .into_iter()
            .collect();
        Self {
            expression: if part == Part::Line {
                expression::of(entity)
            } else {
                expression::Mode::Speech
            },
            context,
            entity,
            part,
            limit,
            sentences,
            known: known(context, entity),
            brief: if kind(&entity.id, "location") {
                vec![atmosphere::voice(&entity.id)]
            } else {
                // The assistant turn, my own view, without the talk.
                let own = (part != Part::Dream && !waking::applies(context, &entity.id, part))
                    .then(|| idiolect(entity, part));
                own.iter()
                    .flat_map(|own| own.lines().map(str::to_string).collect::<Vec<_>>())
                    .chain(
                        transcript_sections(context, entity, part)
                            .into_iter()
                            .filter(|(section, _)| {
                                !matches!(section, Section::Conversation | Section::Earlier)
                            })
                            .flat_map(|(_, line)| {
                                line.lines().map(str::to_string).collect::<Vec<_>>()
                            }),
                    )
                    .filter(|line| !line.is_empty())
                    .collect()
            },
            labels,
            recent: recent_own_lines(context, entity),
            answered: if chatting {
                conversation::heard(context, entity).map(|line| line.text.clone())
            } else {
                (part == Part::Line)
                    .then(|| answered(context, entity).map(|line| line.text.clone()))
                    .flatten()
            },
            speakers: profiles()
                .as_object()
                .expect("profiles")
                .values()
                .filter_map(|p| p["name"].as_str())
                .filter(|n| *n != own)
                .map(str::to_string)
                .collect(),
            others: if chatting {
                let mut others = conversation::others_lines(context, entity);
                others.extend(between::quoted(context, entity));
                others
            } else {
                Vec::new()
            },
            recital: if chatting {
                between::lines(context, entity)
            } else {
                Vec::new()
            },
        }
    }

    /// Reduce a plain reply to the words themselves, then reject it when it
    /// breaks shape, speaks as an assistant, names someone the scene does not
    /// know, copies an example, or repeats the play or a recent line.
    /// Tests read each detector strictly: the first flag is an error here.
    #[cfg(test)]
    pub(super) fn clean(&self, raw: &str, finished: bool) -> Result<String, &'static str> {
        let (text, flags) = self.verdict(raw, finished)?;
        flags.first().map_or(Ok(text), |flag| Err(*flag))
    }

    #[cfg(test)]
    pub(super) fn flags(&self, raw: &str) -> Vec<&'static str> {
        let published = self.verdict(raw, true);
        published.map_or_else(|_| Vec::new(), |(_, flags)| flags)
    }

    #[cfg(test)]
    pub(super) fn verdict(
        &self,
        raw: &str,
        finished: bool,
    ) -> Result<(String, Vec<&'static str>), &'static str> {
        self.verdict_with_delivery(raw, finished)
            .map(|(text, flags, _)| (text, flags))
    }

    pub(super) fn for_publication(
        &self,
        raw: &str,
        finished: bool,
    ) -> Result<DeliveryVerdict, &'static str> {
        let result = self.verdict_with_delivery(raw, finished)?;
        if self.part == Part::Line && !self.context.channel && result.1.contains(&"custody") {
            return Err("custody");
        }
        if self.part == Part::Line
            && self.entity.poem.is_none()
            && self.expression == expression::Mode::Speech
            && !super::card_exchange::on_topic(self.context, self.entity, &result.0)
        {
            return Err("card subject");
        }
        if self.part == Part::Line
            && !self.context.channel
            && kind(&self.entity.id, "avatar")
            && self.expression == expression::Mode::Speech
            && self
                .context
                .outcome
                .as_ref()
                .is_some_and(|o| o.card.kind != "talk")
            && !observations::fuel_matches(&result.0, self.context, &self.entity.id)
        {
            return Err("observable_state");
        }
        if self.part == Part::Line
            && !self.context.channel
            && !kind(&self.entity.id, "avatar")
            && (result.1.contains(&"observable_state")
                || !observations::talk_matches(&result.0, self.context, &self.entity.id))
        {
            return Err("observable_state");
        }
        if self.part == Part::Line
            && !self.context.channel
            && self
                .context
                .outcome
                .as_ref()
                .is_some_and(|o| o.card.kind == "talk")
            && kind(&self.entity.id, "avatar")
            && self.expression == expression::Mode::Speech
        {
            if self.entity.poem.is_none() && result.0.trim_end().ends_with(',') {
                return Err("talk narration");
            }
            for reason in &result.1 {
                match *reason {
                    "repeat" | "echoed brief" => return Err("repeat"),
                    "false_claim" => return Err("custody"),
                    "unknown entity" | "observable_state" | "story_outcome" => {
                        return Err("observable_state")
                    }
                    "narration tag" | "stage action" | "self-narration" | "other speaker" => {
                        return Err("talk narration")
                    }
                    _ => {}
                }
            }
            let cue = conversation::user(self.context, self.entity);
            if cue.starts_with("You face ") && result.0.to_lowercase().contains(&cue.to_lowercase())
            {
                return Err("repeat");
            }
            if self.unfamiliar_name(&result.0)
                || conversation::station_talk::unsupported(self.context, self.entity, &result.0)
            {
                return Err("observable_state");
            }
        }
        Ok(result)
    }

    fn unfamiliar_name(&self, text: &str) -> bool {
        let mut article = false;
        for word in text.split_whitespace() {
            let token = word.trim_matches(|c: char| !c.is_alphabetic());
            if article
                && token.chars().next().is_some_and(char::is_uppercase)
                && token.chars().count() >= 3
            {
                let noun = token.to_lowercase().replace('’', "'");
                let matches =
                    |known: &str| mentions(&known.to_lowercase().replace('’', "'"), &noun);
                let known = self.known.iter().any(|id| matches(&name(id)))
                    || self.brief.iter().any(|line| matches(line))
                    || knowledge::reserved_names(self.context, &self.entity.id, self.part)
                        .iter()
                        .any(|id| matches(&name(id)));
                if !known {
                    return true;
                }
            }
            article = matches!(word.to_lowercase().as_str(), "the" | "that" | "this");
        }
        false
    }

    pub(super) fn verdict_with_delivery(
        &self,
        raw: &str,
        finished: bool,
    ) -> Result<DeliveryVerdict, &'static str> {
        let raw = speech::aloud(raw);
        let own = name(&self.entity.id);
        let mut flags = Vec::new();
        let mut flag = |on: bool, reason: &'static str| {
            if on && !flags.contains(&reason) {
                flags.push(reason);
            }
        };
        // Emoji presentation selectors belong to known symbols; hidden
        // marks in words and all speech keep the full instruction check.
        let instructs = |text: &str| {
            if self.expression == expression::Mode::Emoji {
                instruction::instructs(&expression::instruction_text(text))
            } else {
                instruction::instructs(text)
            }
        };
        // Checked raw, then again once markup and spacing are cleaned away.
        if instructs(raw) {
            return Err("instruction");
        }
        if self.expression != expression::Mode::Speech {
            // Its own shape read back is the prompt, not a reply.
            if raw
                .to_lowercase()
                .contains(&crate::ai_gateway::SHAPE.to_lowercase())
            {
                return Err("instruction");
            }
            let mut text = if self.expression == expression::Mode::Emoji {
                let (text, reduced) = expression::emoji(raw)?;
                flag(reduced, "emoji reduced");
                text
            } else {
                expression::clean(self.expression, raw, &own, self.limit, finished)?
            };
            if instructs(&text) {
                return Err("instruction");
            }
            flag(
                !observations::consistent(&text, self.context),
                "observable_state",
            );
            flag(
                !custody::consistent(&text, self.context, &self.entity.id)
                    || !promise::kept(&text, self.context, &self.entity.id),
                "custody",
            );
            flag(
                promise::asks_unwanted(&text, self.context, &self.entity.id),
                "unwanted_ask",
            );
            flag(
                self.entity.previous.as_deref() == Some(text.as_str()),
                "repeat",
            );
            senses::blur_text(self.context, self.entity, &mut text);
            flag(self.names_unknown(&text), "unknown entity");
            return Ok((text, flags, None));
        }
        // Each line without its stage directions. A line that is only a
        // direction ("(I strum my lyre.)") is passed over, and a character
        // whose reply opens in narration speaks from its first line that
        // talks to someone.
        let avatar = kind(&self.entity.id, "avatar");
        let staged: Vec<(&str, String, bool)> = speech::unlabelled(raw)
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .map(|l| {
                let (text, directed) = unstage(l);
                (l, text, directed)
            })
            .collect();
        if staged.is_empty() {
            return Err("empty");
        }
        let talks = |text: &str| {
            let body = text
                .split_once(':')
                .filter(|(head, _)| head.split_whitespace().count() <= 3)
                .map_or(text, |(_, body)| body);
            body.split_inclusive(['.', '!', '?', '\u{2026}'])
                .enumerate()
                .any(|(i, s)| framing::spoken(s, i == 0))
        };
        // Narration I may pass over sets the scene; narration of someone
        // else ("The Bard clears his throat.") leads into their words, not
        // mine.
        let scenery = |text: &str| {
            text.split_inclusive(['.', '!', '?', '\u{2026}'])
                .enumerate()
                .all(|(i, s)| framing::scenery(s, i == 0) && !self.of_others(s))
        };
        let first = staged
            .iter()
            .position(|(_, t, _)| !t.is_empty())
            .unwrap_or(0);
        let at = match staged[first..].iter().position(|(_, t, _)| talks(t)) {
            Some(i)
                if avatar
                    && !talks(&staged[first].1)
                    && staged[first..first + i].iter().all(|(_, t, _)| scenery(t)) =>
            {
                first + i
            }
            _ => first,
        };
        let line = staged[at].0;
        let mut cut_line = staged.len() > at + 1;
        flag(avatar && staged[..=at].iter().any(|s| s.2), "stage action");
        let mut text = staged[at].1.clone();
        let mut delivery = avatar
            .then(|| {
                staged[..=at].iter().rev().find_map(|(line, _, directed)| {
                    directed.then(|| speech::stage_delivery(line)).flatten()
                })
            })
            .flatten();
        // An answer in quotes, as a prefilled reply continues it after a
        // heard line: my own spans, without their tags or the narration
        // between them. A span tagged to someone else ("Then stay,” Pip
        // says) is theirs. Speaking first, quoted words are prose only
        // when a tag follows them (`“Menelaus,” I say, my voice low.`),
        // which is counted; "Keep it lit," my mother said is speech.
        let mut finished = finished;
        let said = (avatar && speech::opens(&text)).then(|| {
            let rest: Vec<&str> = staged[at..].iter().map(|s| s.1.as_str()).collect();
            speech::own_words(&rest.join("\n"), &self.speakers, self.answered.as_deref())
        });
        if let Some(said) = said.filter(|s| self.answered.is_some() || s.tagged) {
            flag(self.answered.is_none(), "narration tag");
            flag(said.other, "other speaker");
            if !said.text.trim().is_empty() {
                delivery = said.delivery.or(delivery);
                text = said.text;
                cut_line = false;
                finished |= said.closed;
            }
        }
        if instruction::instructs(&text) {
            return Err("instruction");
        }
        loop {
            let trimmed = text.trim_start();
            let label = trimmed.split_once(':').filter(|(head, _)| {
                let head = head.trim();
                head.len() <= own.len() + 24
                    && (head.starts_with(&own)
                        || head.eq_ignore_ascii_case(&self.entity.id)
                        || head.eq_ignore_ascii_case("me"))
            });
            match label {
                Some((_, rest)) => text = rest.to_string(),
                None => break,
            }
        }
        // A second speaker tag ends this entity's turn.
        for profile in profiles().as_object().expect("profiles").values() {
            if let Some(other) = profile["name"].as_str().filter(|n| *n != own) {
                if let Some(at) = text.find(&format!("{other}:")) {
                    text.truncate(at);
                }
            }
        }
        let quotes: &[char] = &[
            '"', '\'', '\u{201c}', '\u{201d}', '\u{2018}', '\u{2019}', ' ',
        ];
        let text = text.trim().trim_matches(quotes);
        let mut said = Vec::new();
        let mut chars = text.char_indices().peekable();
        let mut start = 0;
        while let Some((i, c)) = chars.next() {
            if matches!(c, '.' | '!' | '?' | '\u{2026}') {
                let next = chars.peek().map(|(_, n)| *n);
                if next.is_none_or(|n| {
                    n.is_whitespace()
                        || quotes.contains(&n)
                        || (matches!(c, '?' | '!') && n.is_uppercase())
                }) {
                    let end = i + c.len_utf8();
                    let sentence = text[start..end].trim().trim_matches(quotes);
                    if !sentence.is_empty() {
                        said.push(sentence);
                    }
                    start = end;
                }
            }
        }
        // Saying the heard line back first ("Good evening, Dione. What are
        // you baking? Bread, Vale.") is not my reply: the echo goes.
        if let Some(heard) = &self.answered {
            let heard = plain_words(heard);
            let (mut covered, mut echo) = (0, 0);
            for sentence in &said {
                let words = plain_words(sentence);
                if words.is_empty()
                    || heard.get(covered..covered + words.len()) != Some(words.as_slice())
                {
                    break;
                }
                covered += words.len();
                echo += 1;
            }
            if echo < said.len() && covered >= heard.len().min(3) {
                said.drain(..echo);
            }
        }
        // A reply that opens on the scene ("The rain has begun. Come in,
        // Pip.") speaks from its first sentence to someone.
        if avatar {
            let lead = said
                .iter()
                .enumerate()
                .position(|(i, s)| !framing::scenery(s, i == 0))
                .filter(|&i| framing::spoken(said[i], i == 0))
                .unwrap_or(0);
            if !said[..lead].iter().any(|s| self.of_others(s)) {
                said.drain(..lead);
            }
        }
        let mut kept = String::new();
        let mut kept_said = Vec::new();
        let mut cut = false;
        for sentence in said {
            if kept_said.len() == self.sentences
                || kept.chars().count() + sentence.chars().count() + 1 > self.limit
            {
                cut = true;
                break;
            }
            if !kept.is_empty() {
                kept.push(' ');
            }
            kept.push_str(sentence);
            kept_said.push(sentence);
        }
        let trails = kept.ends_with("...") || kept.ends_with('\u{2026}');
        if cut && trails && kept_said.len() > 1 {
            kept_said.pop();
            kept = kept_said.join(" ");
        }
        // A finished, single-line imperative can stand without punctuation.
        let broken = text.ends_with(['-', '–', '—', '‐', '‑', ',', ':', ';']);
        if kept.is_empty() && finished && bounded(text, self.limit) {
            flag(
                broken || cut_line || text.split_whitespace().count() < 2,
                "shape",
            );
            kept = text.trim_matches(quotes).to_string();
        }
        if !bounded(&kept, self.limit) {
            return Err("shape");
        }
        if self.part == Part::Line
            && kind(&self.entity.id, "location")
            && ((broken && kept_said.is_empty()) || !atmosphere::consistent(&kept, &self.entity.id))
        {
            return Err("atmosphere");
        }
        let talk = self
            .context
            .outcome
            .as_ref()
            .filter(|o| avatar && self.part == Part::Line && o.card.kind == "talk");
        if let Some(target) = talk.and_then(|o| o.card.target.as_deref()) {
            if kept_said.is_empty() {
                kept_said.push(text);
            }
            self.trim_talk_echoes(target, &mut kept_said)?;
            kept = kept_said.join(" ");
            if target == self.entity.id && !self.context.channel {
                if let Some(answer) = self.answered.as_deref().and_then(|line| {
                    framing::short_assent(
                        line,
                        &kept,
                        &name(grounding::acting_avatar(self.context)),
                        &name(target),
                    )
                }) {
                    kept = answer;
                }
            }
            if target == self.entity.id
                && self.answered.as_deref().is_some_and(|heard| {
                    let from = name(grounding::acting_avatar(self.context));
                    framing::echoes_reply(heard, &kept, &from, &name(target))
                        || conversation::station_talk::needs_contribution(self.context, self.entity)
                            && !framing::adds_to(heard, &kept, &from, &name(target))
                })
            {
                return Err("repeat");
            }
            if !observations::talk_matches(&kept, self.context, &self.entity.id) {
                return Err("observable_state");
            }
            if !promise::kept(&kept, self.context, &self.entity.id) {
                return Err("refused gift");
            }
            if !custody::consistent(&kept, self.context, &self.entity.id) {
                return Err("custody");
            }
            let unfinished = kept.ends_with(['-', '–', '—', '‐', '‑'])
                && plain_words(&kept) == plain_words(&name(target));
            let reports_listener = conversation::listener(self.context, &self.entity.id)
                .is_some_and(|id| framing::reports_listener(&kept, &name(&id)));
            if unfinished || reports_listener || kept_said.iter().any(|s| framing::narrates_talk(s))
            {
                return Err("talk narration");
            }
            if grounding::unsupported_object(self.context, &self.entity.id, &kept) {
                return Err("observable_state");
            }
        }
        flag(
            !observations::consistent(&kept, self.context),
            "observable_state",
        );
        if custody::attributes_held_item_to_listener(&kept, self.context, &self.entity.id) {
            return Err("custody");
        }
        flag(
            !custody::consistent(&kept, self.context, &self.entity.id)
                || !promise::kept(&kept, self.context, &self.entity.id),
            "custody",
        );
        flag(
            promise::asks_unwanted(&kept, self.context, &self.entity.id),
            "unwanted_ask",
        );
        flag(
            !recital::consistent(&kept, &self.entity.id, self.entity.poem.as_ref()),
            "story_outcome",
        );
        let false_claim = !grounding::false_claims(self.context, &self.entity.id, &kept).is_empty();
        if false_claim && talk.is_some() {
            return Err("custody");
        }
        flag(false_claim, "false_claim");
        let lower = kept.to_lowercase();
        if framing::assistant(&kept) {
            return Err("assistant");
        }
        senses::blur_text(self.context, self.entity, &mut kept);
        flag(self.names_unknown(&kept), "unknown entity");
        let normal = |s: &str| {
            s.chars()
                .filter(|c| c.is_alphanumeric() || c.is_whitespace())
                .flat_map(char::to_lowercase)
                .collect::<String>()
        };
        let words = |s: &str| {
            normal(s)
                .split_whitespace()
                .map(str::to_string)
                .collect::<Vec<_>>()
        };
        let key = words(&kept).concat();
        if key.is_empty() {
            return Err("empty");
        }
        let repeats = self
            .context
            .action
            .as_deref()
            .is_some_and(|a| words(a).concat() == key)
            || self
                .entity
                .previous
                .as_deref()
                .is_some_and(|p| words(p).concat() == key)
            || self
                .recent
                .iter()
                .chain(self.answered.iter())
                .any(|line| words(line).concat() == key);
        let spoken = words(&kept);
        // Saying the whole line answered again, even inside a longer reply
        // ("Yes, the lamp would help, if you trust me with it."), is a repeat.
        let restates = |line: &String| {
            let line = words(line);
            line.len() >= 4 && spoken.windows(line.len()).any(|run| run == line)
        };
        let repeats = repeats || self.answered.iter().any(restates);
        let runs = |line: &String, n: usize| {
            let line = words(line);
            spoken
                .windows(n)
                .any(|run| line.windows(n).any(|other| other == run))
        };
        let run = |line: &String| runs(line, 6);
        // Saying a fact is speech. Ten words running from one line of the
        // view into the next, three or more on each side, is the prompt
        // read back.
        let (mut view, mut line_of) = (Vec::new(), Vec::new());
        for (i, line) in self.brief.iter().enumerate() {
            for word in words(line) {
                view.push(word);
                line_of.push(i);
            }
        }
        let spans = |at: usize| {
            let head = (at..at + 10).filter(|&k| line_of[k] == line_of[at]).count();
            (3..=7).contains(&head)
        };
        if spoken.windows(10).any(|run| {
            view.windows(10)
                .enumerate()
                .any(|(at, window)| window == run && spans(at))
        }) {
            return Err("echoed brief");
        }
        flag(repeats || self.others.iter().any(&run), "repeat");
        // A character speaks as "I"; a line that names its speaker in the
        // third person ("Vale's eyes flick to Pip") is narration.
        flag(
            avatar && framing::narrates_self(&kept, &own),
            "self-narration",
        );
        // The stage shows the play; a line that narrates the speaker's own
        // deed ("I give the Lamp to Pip.") is a stage direction.
        flag(avatar && stage_action(&kept), "stage action");
        // A line wrapped in its own dialogue tag (`hit you back," I say,
        // keeping my hand…`) leaves a stray quote or tags its speaker.
        // A quote left open by our own sentence trim (`"Keep it lit," my
        // mother told me`) is dropped; one the reply left open is not.
        let marks = |s: &str| s.matches(['"', '\u{201c}', '\u{201d}']).count() % 2 == 1;
        let tagged = dialogue_tag(&kept) || (marks(&kept) && marks(line));
        flag(avatar && tagged, "narration tag");
        if marks(&kept) && !tagged {
            kept.retain(|c| !matches!(c, '"' | '\u{201c}' | '\u{201d}'));
        }
        let echoes = self
            .labels
            .iter()
            .any(|label| conversation::reads_label(&lower, label))
            || conversation::SCAFFOLD
                .iter()
                .any(|phrase| lower.contains(phrase))
            || self.recital.iter().any(restates);
        flag(echoes, "echoed brief");
        // Scene prose or a gesture instead of speech ("The air is still.
        // Damp.", "I shift my weight.") is narration too.
        flag(
            avatar && framing::narrates_scene(&kept_said),
            "self-narration",
        );
        let inner = self.part != Part::Line && avatar;
        flag(inner && !first_person(&kept), "third person");
        flag(inner && invents_item(&kept, &self.known), "unknown item");
        Ok((kept, flags, delivery))
    }

    fn trim_talk_echoes(
        &self,
        target: &str,
        sentences: &mut Vec<&str>,
    ) -> Result<(), &'static str> {
        let actor = grounding::acting_avatar(self.context);
        let listener = name(if actor == self.entity.id {
            target
        } else {
            actor
        });
        let mut seen = BTreeSet::new();
        let key = |line: &str| {
            let mut words = plain_words(line);
            if words.len() >= 5 && line.ends_with('?') && words.last().is_some_and(|w| w == "now") {
                words.pop();
            }
            (line.ends_with('?'), words)
        };
        for line in &self.recent {
            for sentence in line.split_inclusive(['.', '!', '?', '…']) {
                seen.insert(key(sentence));
            }
        }
        if let Some(heard) = self
            .answered
            .as_deref()
            .filter(|_| target == self.entity.id)
        {
            // The same statement with the speaker's name in place of "you" is still an echo.
            let speaker = plain_words(&listener);
            for line in heard.split_inclusive(['.', '!', '?', '…']) {
                let words = plain_words(line);
                if line.ends_with('?') {
                    seen.insert((true, words));
                    continue;
                }
                let named = words
                    .iter()
                    .flat_map(|w| {
                        if w == "you" {
                            speaker.as_slice()
                        } else {
                            std::slice::from_ref(w)
                        }
                    })
                    .cloned()
                    .collect::<Vec<_>>();
                seen.insert((false, named));
                seen.insert((false, words));
            }
        }
        let answering = target == self.entity.id
            && self
                .answered
                .as_deref()
                .is_some_and(|line| line.contains('?'));
        let mut spoken = Vec::<Vec<String>>::new();
        sentences.retain(|s| {
            if !self.context.channel
                && (conversation::station_talk::reopens(self.context, self.entity, s)
                    || super::shared_answers::asks_again(self.context, self.entity, target, s))
            {
                return false;
            }
            let body = s
                .split_once(',')
                .filter(|(who, _)| who.trim().eq_ignore_ascii_case(&listener))
                .map_or(*s, |(_, body)| body);
            let words = key(body);
            if !self.context.channel && !words.0 && words.1.len() >= 5 {
                if spoken.iter().any(|old| {
                    words.1.starts_with(old)
                        || old
                            .windows(6)
                            .any(|phrase| words.1.windows(6).any(|w| w == phrase))
                }) {
                    return false;
                }
                spoken.push(words.1.clone());
            }
            words.1.len() < 3
                || seen.insert(words)
                    && (self.context.channel
                        || !framing::recycles(&self.recent, s, &listener, answering))
        });
        if sentences.is_empty() {
            return Err("repeat");
        }
        Ok(())
    }

    /// Whether a sentence is about someone else: "he", "her", "they" or
    /// another speaker's name, in any case.
    fn of_others(&self, sentence: &str) -> bool {
        let own = name(&self.entity.id).to_lowercase();
        let lower = sentence.to_lowercase().replace('\u{2019}', "'");
        plain_words(&lower).iter().any(|w| {
            [
                "he", "she", "his", "her", "him", "hers", "they", "them", "their",
            ]
            .contains(&w.as_str())
        }) || profiles().as_object().expect("profiles").values().any(|p| {
            p["name"]
                .as_str()
                .map(str::to_lowercase)
                .is_some_and(|n| n != own && mentions(&lower, &n))
        })
    }

    pub(super) fn names_unknown(&self, text: &str) -> bool {
        let disclosed = knowledge::reserved_names(self.context, &self.entity.id, self.part);
        named_spans(text).into_iter().any(|(span, id)| {
            let label = &profiles()[id]["name"];
            !disclosed.contains(&id)
                && (self.context.concealed.contains(id)
                    || (grounding::named(label, &text[span])
                        && !self
                            .known
                            .iter()
                            .any(|known| profiles()[known]["name"] == *label)))
        })
    }
}

/// Whether a sentence narrates the speaker's own present deed with an item:
/// "I give the Lamp to Pip." "I take the Bell." "I give you my word" speaks.
fn stage_action(text: &str) -> bool {
    text.split_inclusive(['.', '!', '?', ';'])
        .map(|s| s.trim().to_lowercase())
        .any(|s| {
            [
                "give", "hand", "pass", "place", "take", "offer", "drop", "put", "set", "lay",
                "leave",
            ]
            .iter()
            .any(|verb| s.starts_with(&format!("i {verb} the ")))
        })
}

/// A line without its stage directions, and whether it had one. *shrugs*
/// and (quietly) are not speech. A word or two emphasised in the middle of
/// a sentence (*click*), or a span glued to a word (the *pond*'s edge), is
/// speech, so it keeps its words rather than leaving a hole.
fn unstage(line: &str) -> (String, bool) {
    let mut text = line.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut directed = false;
    for (open, close) in [('*', '*'), ('(', ')'), ('[', ']')] {
        let mut from = 0;
        while let Some(start) = text[from..].find(open).map(|at| at + from) {
            let inner_start = start + open.len_utf8();
            let Some(len) = text[inner_start..].find(close) else {
                break;
            };
            let end = inner_start + len + close.len_utf8();
            let inner = text[inner_start..inner_start + len].trim().to_string();
            let glued = |c: char| c.is_alphanumeric() || c == '\'' || c == '\u{2019}';
            let emphasis = !inner.is_empty()
                && (text[..start].chars().next_back().is_some_and(glued)
                    || text[end..].chars().next().is_some_and(glued)
                    || (open == '*'
                        && start > 0
                        && end < text.len()
                        && inner.split_whitespace().count() <= 2));
            if emphasis {
                text.replace_range(start..end, &inner);
                from = start + inner.len();
            } else {
                directed |= !inner.is_empty();
                text.replace_range(start..end, "");
                from = start;
            }
        }
    }
    let text = text.replace(['*', '_', '#'], "");
    (
        text.split_whitespace().collect::<Vec<_>>().join(" "),
        directed,
    )
}

/// A sentence's words, lowercased, without punctuation.
fn plain_words(text: &str) -> Vec<String> {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_lowercase)
        .collect()
}

/// Whether `text` names `name` as a whole word.
pub(super) fn mentions(text: &str, name: &str) -> bool {
    text.match_indices(name).any(|(at, _)| {
        let before = text[..at].chars().next_back();
        let after = text[at + name.len()..].chars().next();
        !before.is_some_and(char::is_alphanumeric) && !after.is_some_and(char::is_alphanumeric)
    })
}

pub(super) fn named_spans(text: &str) -> Vec<(std::ops::Range<usize>, &'static String)> {
    static NAMES: OnceLock<Vec<(String, String)>> = OnceLock::new();
    let names = NAMES.get_or_init(|| {
        let mut names: Vec<_> = profiles()
            .as_object()
            .unwrap()
            .keys()
            .map(|id| (name(id).to_ascii_lowercase(), id.clone()))
            .collect();
        names.sort_by_key(|(name, _)| std::cmp::Reverse(name.len()));
        names
    });
    let lower = text.to_ascii_lowercase();
    let mut spans = Vec::new();
    let mut end = 0;
    for (at, _) in lower.char_indices() {
        if at < end
            || lower[..at]
                .chars()
                .next_back()
                .is_some_and(char::is_alphanumeric)
        {
            continue;
        }
        if let Some((name, id)) = names.iter().find(|(name, _)| {
            lower[at..]
                .strip_prefix(name)
                .is_some_and(|after| !after.chars().next().is_some_and(char::is_alphanumeric))
        }) {
            end = at + name.len();
            spans.push((at..end, id));
        }
    }
    spans
}
