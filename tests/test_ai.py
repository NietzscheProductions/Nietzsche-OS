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


class ConnectionTests(TestCase):
    @classmethod
    def setUpClass(cls):
        import base64
        from cryptography.hazmat.primitives import serialization as ser
        from cryptography.hazmat.primitives.asymmetric import rsa
        private = rsa.generate_private_key(public_exponent=65537, key_size=4096)
        cls.env_key = base64.b64encode(private.private_bytes(
            ser.Encoding.DER, ser.PrivateFormat.PKCS8, ser.NoEncryption())).decode()
        cls.user = {"$id": "owner", "status": True, "emailVerification": True}
        cls.headers = {"x-appwrite-user-id": "owner", "x-appwrite-user-jwt": "session"}
        cls.example = "test-provider-credential-1234"

    def setUp(self):
        env = patch.dict(os.environ, {
            "NIETZSCHE_OWNER_ID": "owner", ai.KEY_SETTING: self.env_key,
            "APPWRITE_FUNCTION_PROJECT_ID": "project",
            "APPWRITE_FUNCTION_API_ENDPOINT": "https://test.example/v1",
        }, clear=True)
        env.start()
        self.addCleanup(env.stop)
        ai.private_key.cache_clear()
        self.addCleanup(ai.private_key.cache_clear)
        net = patch.object(ai, "send")
        self.open = net.start()
        self.addCleanup(net.stop)

    def seal(self, key=None, provider="openrouter"):
        import base64
        from cryptography.hazmat.primitives import serialization, hashes
        from cryptography.hazmat.primitives.asymmetric import padding
        public = serialization.load_der_public_key(base64.b64decode(ai.public_key()))
        ciphertext = public.encrypt((key or self.example).encode(), padding.OAEP(
            mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(),
            label=f"Nietzsche AI|owner|{provider}".encode()))
        return base64.b64encode(ciphertext).decode()

    def run_request(self, body, *responses, headers=None):
        self.open.reset_mock()
        self.open.side_effect = [response(r) if isinstance(r, dict) else r for r in responses]
        return FunctionTests.execute(self, body, headers)

    def test_encrypted_owner_store_and_retrieval(self):
        token = self.seal()
        row = {"$id": "openrouter", "sealed": token}
        code, result = self.run_request({"action": "saveKey", "provider": "openrouter", "sealed": token},
                                        self.user, row)
        self.assertEqual((code, result), (200, {"saved": True, "provider": "openrouter"}))
        write = self.open.call_args.args[0]
        self.assertTrue(write.full_url.endswith("/tables/ai_connections/rows/openrouter"))
        self.assertEqual(write.get_method(), "PUT")
        self.assertEqual(write.get_header("X-appwrite-jwt"), "session")
        self.assertEqual(json.loads(write.data), {"data": {"sealed": token}, "permissions": []})
        self.assertNotIn(self.example, str(write.data))
        code, status = self.run_request({"action": "status"}, self.user, {"rows": [row]})
        self.assertEqual(code, 200)
        self.assertTrue(status["canManage"])
        self.assertEqual(status["saved"], ["openrouter"])
        self.assertNotIn(self.example, str(status))
        self.assertNotIn(token, str(status))
        self.assertNotIn(self.env_key, str(status))
        model = next(iter(ai.PROVIDERS["openrouter"]["models"]))
        code, result = self.run_request({"provider": "openrouter", "model": model, "prompt": "Hi"},
                                        self.user, {"rows": [row]},
                                        {"choices": [{"message": {"content": "Hello"}}]})
        self.assertEqual((code, result["text"]), (200, "Hello"))
        req = self.open.call_args.args[0]
        self.assertEqual(req.full_url, ai.ENDPOINTS["openrouter"])
        self.assertEqual(req.get_header("Authorization"), "Bearer " + self.example)
        self.assertIsNone(req.get_header("X-appwrite-jwt"))
        self.assertNotIn(self.example, str(req.data))
        self.assertNotIn(self.example, str(result))

    def test_owner_access_required(self):
        for action in ("saveKey", "disconnect", "chat"):
            code, _ = self.run_request({"action": action, "provider": "openai"}, headers={})
            self.assertEqual(code, 403)
            self.open.assert_not_called()
        code, _ = self.run_request({"action": "saveKey"}, dict(self.user, emailVerification=False))
        self.assertEqual(code, 403)
        self.assertEqual(self.open.call_count, 1)
        code, status = self.run_request({"action": "status"}, headers={})
        self.assertFalse(status["canManage"])
        self.assertNotIn("publicKey", status)
        self.open.assert_not_called()

    def test_wrong_provider_invalid_key_and_invalid_binding(self):
        for provider, value in [("google", self.seal()), ("meta", self.seal()), ("openrouter", "plaintext"),
                                ("openrouter", self.seal("sk-ant-not-a-real-key")), ("openrouter", self.seal("two words here"))]:
            code, result = self.run_request({"action": "saveKey", "provider": provider, "sealed": value}, self.user)
            self.assertEqual(code, 400)
            self.assertEqual(self.open.call_count, 1)
            self.assertNotIn(value, str(result))

    def test_failed_saves_are_reported_and_no_secret_is_echoed(self):
        body = {"action": "saveKey", "provider": "openrouter", "sealed": self.seal()}
        for failure in [TimeoutError(self.example), {"$id": "openrouter", "sealed": "unexpected"}]:
            code, result = self.run_request(body, self.user, failure)
            self.assertEqual(code, 503)
            self.assertNotIn(self.example, str(result))
            self.assertNotIn(body["sealed"], str(result))

    def test_disconnect_requires_confirmation_and_only_affects_selected_provider(self):
        body = {"action": "disconnect", "provider": "openrouter"}
        self.assertEqual(self.run_request(body, self.user)[0], 400)
        code, result = self.run_request(dict(body, confirm=True), self.user, {"$id": "openrouter", "sealed": "-"})
        self.assertEqual((code, result["saved"]), (200, False))
        code, state = self.run_request({"action": "status"}, self.user,
                                       {"rows": [{"$id": "openrouter", "sealed": "-"},
                                                 {"$id": "openai", "sealed": self.seal(provider="openai")}]})
        self.assertEqual(state["configured"], ["openai"])

    def test_server_managed_keys_are_preserved(self):
        os.environ["OPENAI_API_KEY"] = "configured"
        for action in ("saveKey", "disconnect"):
            code, _ = self.run_request({"action": action, "provider": "openai", "confirm": True}, self.user)
            self.assertEqual(code, 409)
            self.assertEqual(self.open.call_count, 1)


if __name__ == "__main__":
    main()
