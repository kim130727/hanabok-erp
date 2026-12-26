import { createRoot } from "react-dom/client";
import { mount } from "./app";
import { apiRequest, connectHost, gateway, hostPayments } from "../src/host";
import { createFirebaseRuntime } from "./firebase";

async function start() {
  if (import.meta.env.VITE_BACKEND_MODE === "django") {
    const session = await connectHost();
    if (!session.authenticated) {
      location.assign("/accounts/login/");
      return;
    }
    mount({
      mode: "django",
      banner: "Django · 호스트 세션",
      api: apiRequest,
      portal: gateway,
      payments: hostPayments,
      canOpen: (p) => "can_view_document" in p && p.can_view_document === true,
      finance: () => false,
      history: [],
    });
    return;
  }
  if (
    import.meta.env.VITE_BACKEND_MODE &&
    import.meta.env.VITE_BACKEND_MODE !== "firebase"
  )
    throw Error();
  const { initializeApp } = await import("firebase/app");
  const {
    getAuth,
    connectAuthEmulator,
    signInWithEmailAndPassword,
    signOut,
    reauthenticateWithCredential,
    EmailAuthProvider,
    updatePassword,
    onAuthStateChanged,
  } = await import("firebase/auth");
  const local = import.meta.env.VITE_FIREBASE_EMULATOR === "true";
  if (local && !["localhost", "127.0.0.1"].includes(location.hostname))
    throw Error();
  let config = local
    ? { projectId: "demo-hanabok", apiKey: "demo-only" }
    : {
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      };
  if (!config.apiKey && !config.projectId) {
    config = await (await fetch("/__/firebase/init.json")).json();
  }
  if (!config.apiKey || !config.projectId) throw Error();
  const auth = getAuth(initializeApp(config));
  if (local) connectAuthEmulator(auth, "http://127.0.0.1:9099");
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    createRoot(document.getElementById("root")!).render(
      <main className="mx-auto max-w-sm p-6 mt-20">
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            try {
              await signInWithEmailAndPassword(
                auth,
                String(data.get("email")),
                String(data.get("password")),
              );
              location.replace("/");
            } catch {
              form.querySelector("output")!.textContent =
                "로그인 정보를 확인하세요.";
            }
          }}
        >
          <h1 className="text-xl font-bold">하나복 ERP 로그인</h1>
          <label>
            이메일
            <input
              className="border w-full p-2"
              type="email"
              name="email"
              autoComplete="username"
              required
            />
          </label>
          <label>
            비밀번호
            <input
              className="border w-full p-2"
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button className="bg-indigo-900 rounded-lg text-white p-3">
            로그인
          </button>
          <output role="alert" />
        </form>
      </main>,
    );
    return;
  }
  onAuthStateChanged(auth, (next) => {
    if (next?.uid !== user.uid) location.reload();
  });
  const runtime = createFirebaseRuntime({
    apiBaseUrl: location.origin,
    getIdToken: () => user.getIdToken(),
    signOut: () => signOut(auth),
    async changePassword(old, password) {
      await reauthenticateWithCredential(
        user,
        EmailAuthProvider.credential(user.email!, old),
      );
      await updatePassword(user, password);
    },
  });
  mount(runtime);
}
start().catch(() => {
  document.getElementById("root")!.textContent =
    "백엔드 설정과 연결을 확인하세요.";
});
