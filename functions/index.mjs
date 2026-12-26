import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { execute, Failure } from "./store.mjs";

initializeApp();
export const hanabokApi = onRequest(
  { region: "asia-northeast3", memory: "512MiB" },
  async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const token = req.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
    const identity =
      token &&
      (await getAuth()
        .verifyIdToken(token, true)
        .catch(() => null));
    if (!identity)
      return res.status(401).json({ detail: "다시 로그인하세요." });
    try {
      const result = await execute(
        getFirestore(),
        identity.uid,
        req.method,
        req.url,
        req.body ?? {},
      );
      res
        .status(req.path.endsWith("/payments/") ? 201 : 200)
        .json(result ?? {});
    } catch (e) {
      if (e instanceof Failure)
        return res.status(e.status).json({ detail: e.message });
      console.error("ERP transaction failed", e.code ?? e.name);
      res.status(500).json({ detail: "저장 상태를 확인하세요." });
    }
  },
);
