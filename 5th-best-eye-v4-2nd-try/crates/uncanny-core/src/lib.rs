//! UNCANNY EYE v4 — unified procedural eye simulation & rendering core in Rust.

pub mod anatomy;
pub mod animation;
pub mod behavior;
pub mod controller;
pub mod emotions;
pub mod glyphs;
pub mod math;
pub mod palettes;
pub mod presets;
pub mod renderer;
pub mod types;

#[cfg(test)]
mod tests;

pub use controller::EyeController;
pub use renderer::EyeRenderer;
pub use types::*;
