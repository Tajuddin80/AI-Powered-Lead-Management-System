/**
 * Theme constants shared by the server layout and the client toggle.
 * Kept out of the "use client" toggle module on purpose: a server component
 * that imports a value from a client module gets a client reference, not
 * the value, so the inline script below must live here.
 */

export const THEME_STORAGE_KEY = "theme";

/**
 * Runs inline in <head> before the page paints, so a saved light theme is
 * applied without a dark-to-light flash. Dark is the default.
 */
export const themeInitScript = `(function(){try{if(localStorage.getItem("${THEME_STORAGE_KEY}")==="light")document.documentElement.dataset.theme="light"}catch(e){}})()`;
