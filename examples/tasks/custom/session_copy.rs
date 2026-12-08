use web_sys::Storage;

fn storage() -> Option<Storage> {
    web_sys::window()?.session_storage().ok().flatten()
}

pub async fn get(key: &str) -> Option<String> {
    storage()?.get_item(key).ok().flatten()
}

pub async fn set(key: &str, value: &str) {
    if let Some(store) = storage() {
        let _ = store.set_item(key, value);
    }
}

pub async fn remove(key: &str) {
    if let Some(store) = storage() {
        let _ = store.remove_item(key);
    }
}

pub async fn clear() {
    if let Some(store) = storage() {
        let _ = store.clear();
    }
}
