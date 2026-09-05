import json, os, urllib.request, urllib.error

def main(context):
    try:
        body=context.req.body or {}
        if isinstance(body,str): body=json.loads(body or "{}")
        prompt=(body.get("prompt") or "").strip()
        workspace_context=body.get("context") or ""
        if not prompt: return context.res.json({"error":"Missing prompt"},400)
        key=os.environ.get("GEMINI_API_KEY")
        if not key: return context.res.json({"error":"GEMINI_API_KEY is not configured"},500)
        model=os.environ.get("GEMINI_MODEL","gemini-2.5-flash")
        payload={"contents":[{"parts":[{"text":workspace_context+"\n\nUser request:\n"+prompt}]}]}
        url=f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
        req=urllib.request.Request(url,data=json.dumps(payload).encode(),headers={"Content-Type":"application/json"},method="POST")
        with urllib.request.urlopen(req,timeout=45) as r: data=json.loads(r.read().decode())
        text=""
        for c in data.get("candidates",[]):
            for p in c.get("content",{}).get("parts",[]):
                if "text" in p: text+=p["text"]
        return context.res.json({"text":text or "The model returned no text."},200)
    except urllib.error.HTTPError as e:
        return context.res.json({"error":f"Gemini HTTP error: {e.code}"},502)
    except Exception as e:
        context.error(str(e)); return context.res.json({"error":"AI function failed"},500)
