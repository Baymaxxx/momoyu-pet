//! Read-only endpoint sampler. COM lives on a separate MTA so an unavailable
//! audio server cannot block pointer restoration. Handles never leave it.
use std::ptr::{null, null_mut};
use std::sync::mpsc::{self, Receiver};
use std::time::{Duration, Instant};
use windows::Win32::{
    Media::Audio::{
        eMultimedia, eRender, Endpoints::IAudioEndpointVolume, IMMDeviceEnumerator,
        MMDeviceEnumerator,
    },
    System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        COINIT_MULTITHREADED,
    },
};
use windows_sys::Win32::Media::Audio::{
    PlaySoundW, SND_ASYNC, SND_MEMORY, SND_NODEFAULT, SND_NOSTOP,
};

pub type Sample = (u64, f32, bool);
pub fn observe() -> Receiver<Sample> {
    let (tx, rx) = mpsc::sync_channel(2);
    let _ = std::thread::Builder::new()
        .name("cursor-volume".into())
        .spawn(move || unsafe {
            if CoInitializeEx(None, COINIT_MULTITHREADED).is_err() {
                return;
            }
            if let Ok(devices) =
                CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
            {
                let mut last = String::new();
                let mut endpoint: Option<IAudioEndpointVolume> = None;
                let mut generation = 0u64;
                loop {
                    let current = (|| {
                        let device = devices.GetDefaultAudioEndpoint(eRender, eMultimedia).ok()?;
                        let id = device.GetId().ok()?;
                        let name = id.to_string();
                        CoTaskMemFree(Some(id.0.cast()));
                        let name = name.ok()?;
                        if endpoint.is_none() || name != last {
                            last = name;
                            endpoint = Some(device.Activate(CLSCTX_ALL, None).ok()?);
                            generation = generation.wrapping_add(1);
                        }
                        let level = endpoint.as_ref()?;
                        Some((
                            generation,
                            level.GetMasterVolumeLevelScalar().ok()?,
                            level.GetMute().ok()?.as_bool(),
                        ))
                    })();
                    if current.is_none() {
                        endpoint = None;
                    }
                    if tx.send(current.unwrap_or((0, 0., true))).is_err() {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(75));
                }
            }
            CoUninitialize();
        });
    rx
}

// Only PlaySound in this application. The WAV's memory must outlive playback.
#[derive(Default)]
pub struct Voice {
    bytes: Vec<u8>,
    playing: Option<Instant>,
}
impl Voice {
    pub fn silence(&mut self) {
        if self.playing.take().is_some() {
            unsafe {
                PlaySoundW(null(), null_mut(), 0);
            }
        }
    }
    pub fn play(&mut self, clip: &[u8], gain: f64) {
        if self
            .playing
            .is_some_and(|s| s.elapsed() < Duration::from_millis(1080))
        {
            return;
        }
        self.silence();
        self.bytes = clip.to_vec();
        let Some(pos) = self.bytes.windows(4).position(|s| s == b"data") else {
            return;
        };
        for sample in self.bytes[pos + 8..].chunks_exact_mut(2) {
            let value = i16::from_le_bytes([sample[0], sample[1]]);
            sample.copy_from_slice(&((value as f64 * gain.clamp(0., 1.)) as i16).to_le_bytes());
        }
        if unsafe {
            PlaySoundW(
                self.bytes.as_ptr().cast(),
                null_mut(),
                SND_ASYNC | SND_MEMORY | SND_NODEFAULT | SND_NOSTOP,
            )
        } != 0
        {
            self.playing = Some(Instant::now());
        }
    }
}
impl Drop for Voice {
    fn drop(&mut self) {
        self.silence();
    }
}
