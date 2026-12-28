use chrono::Local;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub(super) fn now() -> i64 {
    Local::now().timestamp_millis()
}

pub(super) fn today() -> String {
    Local::now().date_naive().to_string()
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub(super) enum Location {
    OnDesktop,
    HoppingToPhone,
    OnPhoneIsland,
    HoppingToDesktop,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub(super) enum Mood {
    Nap,
    Peek,
    Purr,
    PlayBall,
}

#[derive(Deserialize, Debug, Clone, Copy)]
#[serde(rename_all = "snake_case")]
pub(super) enum Touch {
    Purr,
    PlayBall,
}

#[derive(Deserialize, Debug)]
#[serde(deny_unknown_fields)]
pub(super) struct Interaction {
    pub sequence: u64,
    pub action: Touch,
    pub day: String,
}

#[derive(Serialize, Debug, Clone, PartialEq)]
pub(super) struct Accessory {
    slot: &'static str,
    id: String,
    color: Option<String>,
    accent: Option<String>,
    x: f64,
    y: f64,
    scale: f64,
}

fn tint(value: &Value) -> Option<String> {
    value
        .as_str()
        .filter(|s| {
            s.len() == 7 && s.starts_with('#') && s[1..].bytes().all(|b| b.is_ascii_hexdigit())
        })
        .map(str::to_owned)
}

// A positive list keeps imported pictures, file names, profiles and URLs off the wire.
fn wardrobe(loadout: &Value) -> Vec<Accessory> {
    let mut result = vec![];
    for slot in ["headTop", "face", "neck", "headset", "deskProp"] {
        let id = loadout[slot].as_str().unwrap_or_default();
        let id = match (slot, id) {
            (
                "headTop",
                "xmas-antlers" | "witch-hat" | "beret" | "sprout" | "halo" | "straw-hat"
                | "fish-clip" | "chef-hat" | "bucket-hat",
            )
            | ("face", "friday-shades" | "pixel-shades" | "round-glasses" | "heart-blush")
            | ("neck", "winter-scarf" | "red-bowtie")
            | ("deskProp", "monday-coffee") => id,
            ("headset", _) if loadout[slot] == true => "headset",
            _ => continue,
        };
        let pose = &loadout["transforms"][slot];
        result.push(Accessory {
            slot,
            id: id.into(),
            color: tint(&loadout[format!("{slot}Color")]),
            accent: tint(&loadout[format!("{slot}Accent")]),
            x: pose["x"].as_f64().unwrap_or(0.0).clamp(-1.0, 1.0),
            y: pose["y"].as_f64().unwrap_or(0.0).clamp(-1.0, 1.0),
            scale: pose["scale"].as_f64().unwrap_or(1.0).clamp(0.5, 1.8),
        });
    }
    result
}

#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub(super) struct IslandCompanionSnapshot {
    pub cat: &'static str,
    pub wardrobe_accessories: Vec<Accessory>,
    pub location: Location,
    pub mood: Mood,
    pub today_pets: u32,
    pub day: String,
    pub updated_at: i64,
}

impl IslandCompanionSnapshot {
    pub fn new(saved: Value) -> Self {
        let day = today();
        let today_pets = if saved["day"] == day {
            saved["todayPets"]
                .as_u64()
                .and_then(|n| n.try_into().ok())
                .unwrap_or(0)
        } else {
            0
        };
        Self {
            cat: "heimi",
            wardrobe_accessories: vec![],
            location: Location::OnDesktop,
            mood: Mood::Peek,
            today_pets,
            day,
            updated_at: now(),
        }
    }

    pub fn refresh(&mut self, breed: &str, loadout: &Value) -> bool {
        let cat = match super::super::cursor::row(breed) {
            0 => "heimi",
            1 => "huajuan",
            _ => "naigai",
        };
        let items = wardrobe(loadout);
        if self.cat == cat && self.wardrobe_accessories == items {
            return false;
        }
        self.cat = cat;
        self.wardrobe_accessories = items;
        true
    }

    pub fn roll_day(&mut self, day: String) -> bool {
        if self.day == day {
            return false;
        }
        self.day = day;
        self.today_pets = 0;
        true
    }

    pub fn phone(&self) -> bool {
        matches!(
            self.location,
            Location::HoppingToPhone | Location::OnPhoneIsland
        )
    }

    pub fn hop(&mut self, away: bool) -> bool {
        if self.phone() == away {
            return false;
        }
        self.location = if away {
            Location::HoppingToPhone
        } else {
            Location::HoppingToDesktop
        };
        if away {
            self.mood = Mood::Nap;
        }
        true
    }

    pub fn land(&mut self) {
        self.location = if self.phone() {
            Location::OnPhoneIsland
        } else {
            Location::OnDesktop
        };
    }

    pub fn interact(&mut self, event: Interaction) {
        // A sleeping computer can receive its queued cuddles after the cat has returned.
        if event.day != self.day {
            return;
        }
        self.mood = match event.action {
            Touch::Purr => {
                self.today_pets = self.today_pets.saturating_add(1);
                Mood::Purr
            }
            Touch::PlayBall => Mood::PlayBall,
        };
    }

    pub fn stamp(&mut self) {
        self.updated_at = now().max(self.updated_at + 1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn three_cats_and_only_shared_clothes() {
        let mut pet = IslandCompanionSnapshot::new(Value::Null);
        for (breed, expected) in [
            ("calico", "huajuan"),
            ("ragdoll", "naigai"),
            ("black", "heimi"),
        ] {
            let clothes = json!({"headTop":"beret","face":"round-glasses","neck":"red-bowtie",
                "headset":true, "customSticker":{"dataUrl":"private"}, "neckColor":"#31bf9c",
                "transforms":{"neck":{"x":-20,"scale":9}}});
            assert!(pet.refresh(breed, &clothes));
            assert!(!pet.refresh(breed, &clothes));
            let wire = serde_json::to_value(&pet).unwrap();
            assert_eq!(wire["cat"], expected);
            assert_eq!(wire["wardrobeAccessories"].as_array().unwrap().len(), 4);
            assert_eq!(wire["wardrobeAccessories"][2]["x"], -1.0);
            assert_eq!(wire["wardrobeAccessories"][2]["scale"], 1.8);
            assert!(!wire.to_string().contains("private"));
        }
    }

    #[test]
    fn lock_wake_race_and_local_midnight() {
        let mut pet = IslandCompanionSnapshot::new(json!({"day":today(), "todayPets":2}));
        assert!(pet.hop(true));
        assert!(!pet.hop(true));
        assert!(pet.hop(false));
        pet.land();
        assert_eq!(pet.location, Location::OnDesktop);
        assert!(pet.hop(true));
        pet.land();
        assert_eq!(pet.location, Location::OnPhoneIsland);
        let before = pet.updated_at;
        for (sequence, action) in [(1, Touch::Purr), (2, Touch::PlayBall)] {
            pet.interact(Interaction {
                sequence,
                action,
                day: today(),
            });
            pet.stamp();
        }
        assert_eq!(pet.today_pets, 3);
        assert!(pet.updated_at > before);
        assert_eq!(pet.mood, Mood::PlayBall);
        pet.roll_day("next".into());
        pet.interact(Interaction {
            sequence: 3,
            action: Touch::Purr,
            day: today(),
        });
        assert_eq!(pet.today_pets, 0);
    }
}
