# 영수증 OCR 에셋

앱 안에서 영수증 사진을 글자 인식(OCR)할 때 쓰는 파일이에요. 외부 API·유료 서버 없이 동작하게 하려고
앱 번들에 함께 넣었어요. `npm run sync:tesseract` 로 다시 만들 수 있어요.

| 파일 | 무엇 | 출처 |
| --- | --- | --- |
| `tesseract.min.js`, `worker.min.js` | OCR 엔진(tesseract.js v7) | https://github.com/naptha/tesseract.js (Apache-2.0) |
| `core/*.wasm.js` | OCR 코어(기기 SIMD 지원에 따라 골라 씀) | https://github.com/naptha/tesseract.js-core (Apache-2.0) |
| `lang/kor.traineddata.gz` | 한국어 학습 데이터 | https://github.com/tesseract-ocr/tessdata (Apache-2.0) |

사용자 사진은 기기 안에서만 처리하고, 서버로 보내지 않아요.
