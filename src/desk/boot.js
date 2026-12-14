// The desk page's entry. On the iPad, the page at the top level is only the
// host (host.js), which keeps the screen on and shows the desk in a frame;
// inside that frame, or on a computer, it's the desk itself (desk.js).
// ?solo skips the host.
import "./desk.css";
import "./marco.css";
import { host } from "./host.js";

const touch = "ontouchstart" in window;
const solo = /[?&#]solo\b/.test(location.search + location.hash);
if (window.top === window && touch && !solo) host();
else import("./desk.js");
