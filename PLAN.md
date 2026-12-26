# WorkPDF

## 已實作

`mentalok.workpdf` 以唯讀方式開啟 `.pdf`（64 MiB 以內），支援 `files.onOpen`、桌面選檔及獨立網頁選檔。可翻頁、指定頁碼、縮放、查看縮圖（每批六頁）及內部大綱（每批 20 筆，最多 5,000 筆，最多 32 層）。介面有 12 種語系，啟動時優先使用 HTML `lang`，否則用瀏覽器語系。圖示隨套件提供。

可選取本頁文字並標示；若要附加註記，先在工具列輸入最多 500 字元，再選取文字按「螢光標示」。可在「註記」跳頁及移除本次加入的標示。單次選取上限 1,000 個 UTF-16 單位、128 個矩形，每份文件最多新增 500 筆。選擇「另存副本」輸出標準 PDF Highlight 及 Unicode 註記；桌面必須由使用者選擇不同檔名，獨立網頁使用下載。主機使用 `system` 提醒未存變更、確認捨棄。

## Agent 工具

已安裝的 WorkApp：以空字串（不是 `{}`）呼叫 `pdf_state` 取得目前文件的 `token` 與 `revision`。所有非空 JSON 必須帶同一個 `token`。

- `pdf_text` 每次 1,000 個 UTF-16 單位，`pdf_search` 每次五頁且每頁首筆，`pdf_jump` 指定頁碼（從 1 起）。`pdf_outline` 分批列出內部大綱。
- `pdf_selection` 讀取當前選取；`pdf_highlight` 必須在提交時符合原有選取識別碼、頁碼與版本，不能自行指定座標。`pdf_marks` 每次列出五筆本次加入的註記。
- `pdf_save_copy` 驗證版本後只顯示另存提示，不接受路徑、不會自行寫檔。`awaitEditor` 直接回傳結果；`pdf_result` 須帶 `token` 和 `ticket`，只重播最近十秒內的最後一筆回覆，不代表即時內容。

`active-view` 僅接受可見且獲主機授權的視窗。每份文件使用新 token，約三秒一次心跳、八秒租約；隱藏、換檔或關閉時撤銷。每次只接受一筆請求，期限 25 秒；拒絕重複認領與非擁有者。逾期狀態在後續工作流程呼叫時清除。DEV 不提供 Agent 工具。

## 授權與限制

直接使用 PDF.js 5.4.624（Mozilla Foundation，Apache-2.0），靜態載入本地 fake worker，停用 WASM、eval 及 worker fetch。不引入 Kyrven 或 PDFSlick。匯出使用 pdf-lib（MIT）；建置時將 PDF.js、React、React DOM、Scheduler、pdf-lib 及其依賴的授權寫入 `dist/THIRD-PARTY-NOTICES.txt`。WorkPDF 本身未授予開源授權。

未實作 OCR、密碼輸入、正文編輯、既有註記編輯或數位簽章保留；重寫 PDF 可能使簽章失效。未附外部 CMap、標準字型或進階解碼資源，部分字形及圖片可能缺失。主執行緒處理大型 PDF 可能卡頓。後續再評估全文搜尋與大型文件效能。

驗證：`npm ci`、`npm test`、`npm run typecheck`、`npm run build`、`npm run validate`。有 Chrome 時使用 `npm run smoke` 驗證 CSP、獨立選檔、雙視窗及模擬 SDK 往返。`npm run dev` 啟動獨立預覽。
