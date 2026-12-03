function i(t){if(t.startsWith("file://")){let e=decodeURIComponent(t.slice(7));return/^\/[A-Za-z]:/.test(e)&&(e=e.slice(1)),e}return null}export{i as f};
