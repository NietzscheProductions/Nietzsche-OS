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
        net = patch.object(ai, "send")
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
        self.assertEqual(self.execute({"action": "status"}), (200, {"ready": True, "configured": ["openai"]}))
        os.environ["OPENAI_API_KEY"] = ""
        self.assertEqual(self.execute({"action": "status"}), (200, {"ready": False, "configured": []}))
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
        status, data = self.execute({"prompt": "Plan", "context": "Project X"})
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


    def test_catalog_routes_each_model_to_its_own_provider(self):
        self.assertEqual(set(ai.PROVIDERS), set(ai.ENDPOINTS))
        for provider, config in ai.PROVIDERS.items():
            for model in config["models"]:
                with self.subTest(provider=provider, model=model):
                    key = "private-" + provider
                    os.environ[config["key"]] = key
                    result = {"model": "model-revision"}
                    if provider in ai.RESPONSES:
                        result["output"] = [{"type": "message", "content": [
                            {"type": "output_text", "text": "Hello"}]}]
                    elif provider == "anthropic":
                        result["content"] = [{"type": "thinking", "thinking": "internal"},
                                             {"type": "text", "text": "Hello"}]
                    else:
                        result["choices"] = [{"message": {"content": "Hello"}}]
                    self.open.side_effect = [response(self.verified), response(result)]
                    code, data = self.execute({"provider": provider, "model": model, "prompt": "Hi",
                                               "url": "https://untrusted.invalid/", "key": "ignored"})
                    self.assertEqual(code, 200)
                    self.assertEqual((data["text"], data["model"], data["requestedModel"]),
                                     ("Hello", "model-revision", model))
                    request = self.open.call_args.args[0]
                    self.assertEqual(request.full_url, ai.ENDPOINTS[provider])
                    body = json.loads(request.data)
                    self.assertEqual(body["model"], model)
                    self.assertNotIn(key, str(body))
                    self.assertNotIn(key, str(data))
                    if provider == "anthropic":
                        self.assertEqual(request.get_header("X-api-key"), key)
                        self.assertIn("Nietzsche AI", body["system"])
                        self.assertIsNone(request.get_header("Authorization"))
                    else:
                        self.assertEqual(request.get_header("Authorization"), "Bearer " + key)
                    self.assertIn("Nietzsche AI", str(body))
                    self.assertEqual(body.get("messages", body.get("input"))[-1]["content"], "Hi")

    def test_no_fallback_to_another_provider(self):
        code, data = self.execute({"prompt": "Hi", "provider": "google", "model": "gemini-helium"})
        self.assertEqual(code, 503)
        self.assertFalse(data["ready"])
        self.assertEqual(self.open.call_count, 1)

    def test_reject_unknown_models_and_website_only_services(self):
        for name, model in [("copilot", "web"), ("other", "gpt-5.4"), ("openai", "arbitrary"),
                            ("google", "gpt-5.4"), ("openrouter", "https://example.org/"),
                            ("openrouter", "openrouter/auto"), ("openrouter", "hello/world?key=x")]:
            with self.assertRaises(ValueError):
                ai.select_model({"provider": name, "model": model})
        model = "an-org/custom-model:free"
        self.assertEqual(ai.select_model({"provider": "openrouter", "model": model}),
                         ("openrouter", model))

    def test_response_formats(self):
        self.assertEqual(ai.unpack("anthropic", {"stop_reason": "max_tokens", "content": [
            {"type": "text", "text": "A"}, {"type": "text", "text": "B"}]}), ("A\nB", True))
        self.assertEqual(ai.unpack("google", {"choices": [{"message": {
            "content": [{"type": "text", "text": "Hi"}]}, "finish_reason": "length"}]}), ("Hi", True))
        self.assertIsNone(ai.NoRedirects().redirect_request(None, None, 302, "", {}, "https://example.org/"))


if __name__ == "__main__":
    main()
