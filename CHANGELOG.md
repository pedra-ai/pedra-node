# Changelog

## Unreleased

- **Reels from walkthrough videos** (video chat): `createVideoChat`,
  `sendVideoChatMessage`, `getVideoChat` (with `waitSeconds` long-poll),
  `waitForVideoChat`, `confirmVideoChatProposal` and
  `restoreVideoChatVersion`. The same chat as "Video from chat" in the Pedra
  app: send raw videos and a request in words, get a vertical reel back. 10
  credits per reel including 10 changes, then 1 per change.
- `addLocalVideos(propertyId, paths)`: stream MP4/MOV/WebM files (up to 2 GB)
  into a property through a video upload link; they go with the next video
  chat message on it.
- `createUploadLink` takes `type: "video"`.

## 0.7.0

- `furnishSameRoom` (`/furnish_same_room`): stage 2 to 10 photos of the same
  room so every angle gets the same furniture in the same places. Stages the
  first photo in `style` (or copies `referenceImageUrl`), then furnishes the
  other angles from it. 1 credit for the first photo, 2 per extra angle. Runs
  in the background: returns a `jobId`.
- `getFurnishSameRoom(jobId)` and `waitForFurnishSameRoom(jobId)` read the job:
  `processing`, `ready`, `partial` or `failed`, with one output per photo.

## 0.6.0

- `correctPerspective` (`/correct_perspective`): straightens vertical lines
  only, without the enhance pass. 1 credit.
- `makeHD` (`/make_hd`): AI upscale to a sharper, higher-resolution photo.
  1 credit. Takes `propertyId` and `name` but not `preserveAspectRatio`, since
  the output is meant to be larger than the input.

## 0.5.1

- `VideoEffect` adds `"sky-transition"` (needs `secondImageUrl`, 5 credits) and
  the free `"lite-zoom-in"` / `"lite-zoom-out"`: a subtler 3D push rendered
  without an AI video model, 0 credits like `"static"`.

## 0.5.0

- **Save edits into a property.** Every image method (`enhance`, `furnish`,
  `empty`, `renovation`, `editViaPrompt`, `sky`, `remove`, `blur`,
  `enhanceAndCorrectPerspective`) accepts `propertyId`, `name` and
  `preserveAspectRatio` (shared `ImageEditOptions` type). With `propertyId`
  the result lands in that property's gallery; with `name` too, the input
  photo is saved there under that name in the same call.
- `ImageResponse.source` (`{ imageId, name }`): the original photo a result was
  made from, when `propertyId` was sent.
- `addImagesToProperty` accepts `names`, one per image.
- `enhance` / `enhanceAndCorrectPerspective` accept `highFidelity`, the API's
  name for it. `preserveOriginalFraming` is deprecated: the API never read it,
  so it is now sent as `highFidelity`.

## 0.4.0

- **Virtual tours.** New methods for the Virtual Tour API: `createVirtualTour`,
  `getVirtualTour`, `listVirtualTours`, `updateVirtualTour`,
  `addVirtualTourScenes`, `deleteVirtualTour`, and `createUploadLink`, with
  typed params/responses (`VirtualTour`, `VirtualTourJobResponse`,
  `TourScene`, `TourLink`, …).
- `waitForVirtualTour(tourId, { intervalMs, timeoutMs })` polls until the tour
  is `ready` or `failed` (a failed build resolves with `status: "failed"` and
  `error`; it doesn't throw).
- `addLocalPanoramas(propertyId, paths)` (Node): uploads 360° photo files from
  disk as base64 `data:` URIs, in order, batched under the API's 10-per-call and
  50 MB body limits. Unsendable files are reported in `failed`.
- `listPropertyImages` and `addImagesToProperty` accept `type: "photo" | "360"`.
- `generateVoice` accepts `voiceId`; `musicLibrary` returns `voicesByLanguage`.
- **Agent signup, no API key needed.** `requestAccess({ email, agentName })`,
  `getAccessStatus(requestId)` and `waitForAccess(requestId, { intervalMs,
  timeoutMs })` (also as `Pedra.requestAccess` etc.): Pedra emails the person a
  confirmation link, and the approved status carries the new `apiKey`.
  `waitForAccess` resolves with `denied` / `expired` rather than throwing.
- `createUploadLink` accepts `type: "any" | "360"` (default `"any"`: regular
  photos and 360° photos) and returns `type` and `maxFiles`.
- `PedraApiError.code` exposes the response's `code` (e.g. `upload_limit`,
  `upload_link_limit`, `rate_limited`, `tour_exists`).

## 0.1.0

- Initial release.
- Full coverage of the Pedra API: `enhance`, `enhanceAndCorrectPerspective`,
  `empty`, `furnish`, `renovation`, `editViaPrompt`, `sky`, `remove`, `blur`,
  `createVideo`, `credits`, `feedback`.
- TypeScript typings, normalized image responses, and typed errors
  (`PedraError`, `PedraApiError`).
