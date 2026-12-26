#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    #[cfg(windows)]
    if let Some(code) = momoyu_pet_lib::run_native_plugin_worker(&args) {
        std::process::exit(code);
    }
    if args.iter().any(|a| a == "--mcp") {
        momoyu_pet_lib::run_mcp_stdio();
        return;
    }
    if args.iter().any(|a| a == "--hook") {
        momoyu_pet_lib::run_hook_cli(&args);
        return;
    }
    if let Some(action) = momoyu_pet_lib::parse_admin_autostart_cli_action(&args) {
        let code = momoyu_pet_lib::run_admin_autostart_cli(action);
        std::process::exit(code);
    }
    momoyu_pet_lib::run();
}
