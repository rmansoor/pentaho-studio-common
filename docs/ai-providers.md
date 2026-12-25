# Shared AI provider setting

Every Helix assistant (Datasets, Studio Pipelines, Studio Dashboards) uses one AI provider, which an administrator sets
once per server (CWBA-752). This page describes how that setting is stored. It is for developers of the plugins and of
data-access, which reads the file with its own reader.

## Where

- The setting is the repository file `/etc/studio-common/ai-providers.json`, unversioned.
- The file and its folder must be administrators-only: owned by an administrator, inheriting nothing, and with no
  entries but the administrator role's. This is the check in `org.pentaho.studio.pdi.AdminOnly`. Otherwise a reader
  ignores the file, and the assistants say they aren't set up.
- The key is encrypted with the server's shared key file `pentaho-solutions/system/studio-secrets/studio-ai.key`, which
  is outside the repository (`org.pentaho.studio.common.secrets.Secrets`, format `aesgcm1:`).

## Format (version 1)

```json
{
  "version": 1,
  "provider": "claude",
  "model": "claude-opus-5-5",
  "endpoint": "",
  "deployment": "",
  "apiVersion": "",
  "apiKey": "aesgcm1:…",
  "updatedBy": "admin",
  "updatedAt": 1767000000000,
  "region": "",
  "accessKeyId": "",
  "sessionToken": ""
}
```

| Field | Meaning |
|---|---|
| `version` | The format version. A reader refuses a higher version rather than guess. |
| `provider` | `claude`, `openai`, `azure-openai`, `gemini`, `bedrock` or `openai-compatible`. Any other value reads as no provider. |
| `model` | The model id. Azure doesn't use it. For Bedrock, a model id or an inference profile id, such as `us.anthropic.claude-…`. |
| `endpoint` | For `azure-openai`: `https://<resource>.openai.azure.com`. For `openai-compatible`: the API's base address, for example `http://localhost:11434/v1`. Empty for the other providers. No trailing slash, and no user, password, query or fragment. |
| `deployment`, `apiVersion` | For `azure-openai` only. Plain names: letters, digits, `.`, `_` and `-`. |
| `apiKey` | The key, sealed with `Secrets.seal(key, "/etc/studio-common/ai-providers.json#apiKey:" + provider)`. For Bedrock, the secret access key. Empty when no key is saved; an OpenAI-compatible endpoint may need none. See the key rules below. |
| `region` | Bedrock only: the AWS region, such as `us-east-1`. |
| `accessKeyId` | Bedrock only: the access key's id. It isn't secret, and is stored in clear. |
| `sessionToken` | Bedrock only, optional: a temporary credential's session token, sealed like `apiKey` with the field name `sessionToken` in the context. |
| `updatedBy`, `updatedAt` | Who saved the setting last, and when, in epoch milliseconds. |

## Key rules

- The sealed key and session token are bound to their provider: the same value under another provider doesn't decrypt.
- A key that isn't sealed is ignored.
- A key is kept only while the provider stays the same. Changing the provider without entering a new key clears it, along
  with the Bedrock access key id and session token, so a saved key never goes to another company.
- The key is never returned to a browser. Views show only whether a key is saved.

## Rules a writer keeps

- Fields that don't belong to the chosen provider are stored empty.

## Calls

`org.pentaho.studio.common.ai.Providers.open(settings)` returns a `ChatProvider` for the setting. Every client:

- connects within 10 seconds, and gives up on a call after 120 seconds;
- supports tool calls;
- sends the provider's own reply back unchanged on the next turn, which keeps Claude's thinking and Gemini's thought
  signatures;
- reports a failed call as a `ProviderError`: the HTTP status (0 when the provider can't be reached) and a message of
  at most 300 characters with the key removed.

How each provider gets the key:

- **Gemini:** in the `x-goog-api-key` header, never in the address.
- **Azure:** in the `api-key` header.
- **Bedrock:** never sent at all. Each request to `https://bedrock-runtime.<region>.amazonaws.com/model/<model>/converse`
  is signed with AWS Signature Version 4, with no AWS SDK. Converse has no answer schema for every model, so a request
  with an output schema asks for matching JSON in its instructions, and the caller checks the answer.
- **The others:** as a bearer token. Claude goes through the official Anthropic SDK, which each plugin bundles.
