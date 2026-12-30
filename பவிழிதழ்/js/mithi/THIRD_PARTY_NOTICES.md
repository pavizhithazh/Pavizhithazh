# Pavizhithazh audio generation notices

- **Mithi Tiny model and browser inference:** Oomni, Apache License 2.0. The model is loaded on the authenticated editor's browser only when audio generation is requested. Model revision: `b56ed156bbcbd059bc70985542c01c16ed1d06ef`.
- **Mithi Tiny browser frontend:** Oomni Mithi Tiny Demo, Apache License 2.0. Source revision: `3638bcfb4a32ba0c0953e0fae7bfbfcb48b8c587`.
- **ONNX Runtime Web 1.20.1:** MIT License. JavaScript runtime is hosted in this repository; its WebAssembly runtime file is loaded from jsDelivr.
- **eSpeak NG:** GPL-3.0-or-later. Browser runtime is in this repository; language data is served from the pinned upstream demo revision. The upstream COPYING notice is included at `vendor/espeak/COPYING`.
- **Pyodide 0.26.4:** Mozilla Public License 2.0 (MPL-2.0), loaded from the official CDN.
- **lamejs 1.2.1:** LGPL-3.0, loaded as a separate JavaScript file from `/js/lame.min.js`. The upstream license is included as `LAME-LICENSE.txt`.

Audio generation happens only when an authenticated Pavizhithazh administrator publishes a work or explicitly starts the backfill process. Generated MP3s are stored in the public `work-audio` Storage bucket. Readers play/stream only the MP3 file; they do not download the TTS model. Literary text is not sent to an external text-to-speech API.
