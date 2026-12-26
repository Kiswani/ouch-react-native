# ouch-react-native

```tsx
import { Ouch, OuchProvider } from "ouch-react-native";
Ouch.start("pk_test_…", { appVersion: "1.4.0" });
export default () => <OuchProvider><App /></OuchProvider>;
```

Records fetch / XMLHttpRequest calls, console output and uncaught errors. Install `react-native-view-shot` for screenshots; password fields are blacked out, and so is anything you wrap in `<OuchPrivate>`.
