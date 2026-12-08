import json


def encode_json_body(payload) -> str:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8").hex()


def secure_post(client, path: str, payload=None, **options):
    if payload is None:
        return client.post(path, **options)
    return client.post(
        path,
        data=encode_json_body(payload),
        content_type="text/plain",
        **options,
    )
