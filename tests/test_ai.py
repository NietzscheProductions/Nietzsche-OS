"""Offline checks for the Appwrite entrypoint. No cloud account required."""
import importlib.util
import io
import json
import os
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import patch
from urllib.error import HTTPError

path = Path(__file__).resolve().parents[1] / "functions/ai/main.py"
spec = importlib.util.spec_from_file_location("ai", path)
ai = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ai)


def response(data):
    return io.BytesIO(json.dumps(data).encode())


class FunctionTests(TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {
            "NIETZSCHE_OWNER_ID": "owner", "OPENAI_API_KEY": "test-value",
            "APPWRITE_FUNCTION_PROJECT_ID": "project",
            "APPWRITE_FUNCTION_API_ENDPOINT": "https://test.example/v1",
        }, clear=True)
        env.start()
        self.addCleanup(env.stop)
        net = patch.object(ai.urllib.request, "urlopen")
        self.open = net.start()
        self.addCleanup(net.stop)
        self.headers = {"x-appwrite-user-id": "owner", "x-appwrite-user-jwt": "token"}
        self.verified = {"$id": "owner", "status": True, "emailVerification": True}
        self.open.side_effect = [response(self.verified)]

    def execute(self, body, headers=None):
        req = SimpleNamespace(body_json=body, headers=self.headers if headers is None else headers)
        res = SimpleNamespace(json=lambda data, code: (code, data))
        return ai.main(SimpleNamespace(req=req, res=res))

    def test_status_is_free_and_discloses_no_secret(self):
        self.assertEqual(self.execute({"action": "status"}), (200, {"ready": True}))
        os.environ["OPENAI_API_KEY"] = ""
        self.assertEqual(self.execute({"action": "status"}), (200, {"ready": False}))
        self.open.assert_not_called()

    def test_reject_guests_and_unrelated_users(self):
        for headers in [{}, {"x-appwrite-user-id": "other"}, {"x-appwrite-user-id": "owner"}]:
            self.assertEqual(self.execute({"prompt": "hi"}, headers)[0], 403)
        self.open.assert_not_called()

    def test_reject_unverified_session(self):
        self.open.side_effect = [response(dict(self.verified, emailVerification=False))]
        self.assertEqual(self.execute({"prompt": "hi"})[0], 403)
        self.assertEqual(self.open.call_count, 1)

    def test_missing_key_skips_openai(self):
        os.environ["OPENAI_API_KEY"] = ""
        self.assertEqual(self.execute({"prompt": "Hi"})[0], 503)
        self.assertEqual(self.open.call_count, 1)

    def test_bad_input_rejected(self):
        for payload in [{"prompt": ""}, {"prompt": "a" * 4001}, {"prompt": "hi", "context": 2},
                        {"prompt": "hi", "history": [{"role": "developer"}, {"role": "assistant"}]}]:
            with self.assertRaises(ValueError):
                ai.messages(payload)

    def test_reply_uses_server_settings_and_plain_text(self):
        result = {"output": [{"type": "reasoning"}, {"type": "message", "content": [
            {"type": "output_text", "text": "One"}, {"type": "output_text", "text": "Two"}]}]}
        self.open.side_effect = [response(self.verified), response(result)]
        status, data = self.execute({"prompt": "Plan", "context": "Project X", "model": "override"})
        self.assertEqual((status, data["text"]), (200, "One\nTwo"))
        request = self.open.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.openai.com/v1/responses")
        body = json.loads(request.data)
        self.assertFalse(body["store"])
        self.assertEqual(body["model"], ai.DEFAULT_MODEL)
        self.assertIn("Project X", body["input"][0]["content"])
        self.assertNotIn("test-value", str(body))

    def test_errors_never_expose_provider_response(self):
        self.open.side_effect = [response(self.verified), HTTPError("example", 429, "private", {}, None)]
        code, data = self.execute({"prompt": "hi"})
        self.assertEqual(code, 429)
        self.assertNotIn("private", str(data))


if __name__ == "__main__":
    main()
