// Teknodoz Remote build defaults: app name, the self-hosted rendezvous/relay server and
// the account/address-book API (lejianwen/rustdesk-api).
// Applied through the same globals a custom.txt client uses, before custom.txt is read,
// so an explicit custom.txt or the user's own network settings still take precedence.
use base::config::keys;
use hbb_common::config;

pub const APP_NAME: &str = "TeknodozRemote";
const SERVER_HOST: &str = "rustdesk.ortakofis.org";
const API_SERVER: &str = "https://remote-api.ortakofis.org";
const SERVER_KEY: &str = "6jgk7PhaAyWNdKEGm6vKBNuqwUKQS5oHeVWshDt7gP8=";

pub fn apply_builtin_defaults() {
    *config::APP_NAME.write().unwrap() = APP_NAME.to_owned();
    let mut defaults = config::DEFAULT_SETTINGS.write().unwrap();
    for (k, v) in [
        (keys::OPTION_CUSTOM_RENDEZVOUS_SERVER, SERVER_HOST),
        (keys::OPTION_RELAY_SERVER, SERVER_HOST),
        (keys::OPTION_KEY, SERVER_KEY),
        (keys::OPTION_API_SERVER, API_SERVER),
    ] {
        defaults.entry(k.to_owned()).or_insert_with(|| v.to_owned());
    }
}

