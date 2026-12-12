# Chatterbox Nano on AWS Lambda

The image runs the pinned Resemble Nano checkpoint on ARM64 CPU. It includes the
model files and produces mono MP3 at 24 kHz. Each warm execution environment
keeps the loaded model and up to 24 reference embeddings in memory.

Use a dedicated ECR repository, a Secrets Manager secret containing a random
bearer token as a raw string, and an ARM64 Linux builder. Select the AWS profile
and region for the target environment before running these commands. The
function URL is reachable over HTTPS. The speech handler checks the bearer
token before reading input or loading the model.

```bash
export AWS_PROFILE=<profile> AWS_REGION=<region>
export NANO_STACK=cosyworld-nano-dev
export NANO_ECR=<account>.dkr.ecr.<region>.amazonaws.com/cosyworld-nano
export NANO_TOKEN_SECRET=<secret-name>
tag=$(git rev-parse --short HEAD)
aws ecr get-login-password | docker login --username AWS --password-stdin "${NANO_ECR%/*}"
docker buildx build --platform linux/arm64 --provenance=false --sbom=false \
  --tag "$NANO_ECR:$tag" --push infra/chatterbox-nano
digest=$(aws ecr describe-images --repository-name "${NANO_ECR##*/}" \
  --image-ids "imageTag=$tag" --query 'imageDetails[0].imageDigest' --output text)
aws cloudformation deploy --stack-name "$NANO_STACK" \
  --template-file infra/chatterbox-nano/service.yml --capabilities CAPABILITY_IAM \
  --parameter-overrides "ImageUri=$NANO_ECR@$digest" "TokenSecretId=$NANO_TOKEN_SECRET"
aws cloudformation describe-stacks --stack-name "$NANO_STACK" --query 'Stacks[0].Outputs'
```

Set the orchestrator's `COSYWORLD_NANO_VOICE_URL` to the `SpeechEndpoint` output,
`COSYWORLD_NANO_VOICE_TOKEN` to the same secret value, and
`COSYWORLD_NANO_VOICE_REVISION` to `nano-71ccd1d-v1`. Keep credentials in the
orchestrator's secret store. For token rotation, create a new secret and update
the stack and caller together.

`GET /healthz` exposes the service revision and whether the responding instance
has loaded its model. For a speech check, send an authenticated
`POST /v1/speech` with JSON fields `text` and `reference`. Encode the raw bytes
of an MP3 or WAV reference as standard base64. The reference must be longer
than five seconds, at most 60 seconds, and at most 512 KiB. Save the binary
`audio/mpeg` response and inspect its `Server-Timing` header. Record wall-clock
time on the first and subsequent requests, listen to the output, and check
Lambda's reported memory and billed duration before enabling the dev caller.

## Optional SnapStart benchmark

Deploy a separate dev stack with `EnableSnapStart=true` to compare restored
cold requests and warm requests. Lambda loads the model before it creates the
snapshot. The stack publishes that version and points the speech URL at its
alias. Read the endpoint output from the benchmark stack.

The first snapshot can take several minutes. Verify that the published version
reports SnapStart optimization as `On` and serves speech within the caller's
deadline. Capture `RESTORE_REPORT` and request duration from CloudWatch. Test
with a new voice as well as a repeat. Delete the benchmark stack after testing
to remove the published snapshot. SnapStart caching has a minimum billing
period of three hours per version.
