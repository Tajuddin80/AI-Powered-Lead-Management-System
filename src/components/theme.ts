// Shared by the layout (server) and the toggle (client). This can't live in
// the "use client" file: a server component importing a value from a client
// file gets a reference, not the string.
export const THEME_STORAGE_KEY = "theme";

// Inline <head> script: applies a saved light theme before the first paint,
// so there's no dark-to-light flash. Dark is the default.
export const themeInitScript = `(function(){try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}})()`;
