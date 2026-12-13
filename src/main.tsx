import {createRoot} from "react-dom/client";import App from "./App";import "@fontsource-variable/onest";import "./styles.css";
// Never let an unexpected async failure close the Android WebView.
addEventListener('unhandledrejection',event=>{event.preventDefault();console.error('Promesa rechazada:',event.reason)});
addEventListener('error',event=>{console.error('Error:',event.error||event.message)});
createRoot(document.getElementById("root")!).render(<App/>);
