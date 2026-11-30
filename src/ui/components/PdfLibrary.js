import { addPdf, getPdf, listPdfs, removePdf } from "../../core/import/pdfLibrary.js";
import { createEl } from "../../core/utils/dom.js";
import { downloadBlob } from "../utils/download.js";

export function PdfLibrary(language) {
  const label = (ru, en) => language === "ru" ? ru : en;
  const section = createEl("section", { className: "pdf-library" });
  const heading = createEl("div", { className: "library-subheading personal-library-heading" });
  heading.append(
    createEl("h3", { text: label("Мои PDF-выкройки", "My PDF patterns") }),
    createEl("span", { text: label("Оригиналы для просмотра и печати", "Originals for viewing and printing") }),
  );
  const input = createEl("input", { attrs: { type: "file", accept: ".pdf,application/pdf" } });
  const upload = createEl("label", {
    className: "secondary-button library-file-button",
    text: label("Добавить PDF", "Add PDF"),
  });
  upload.append(input);
  const status = createEl("p", { className: "library-empty", attrs: { role: "status" } });
  const list = createEl("div", { className: "personal-library-grid" });
  section.append(heading, upload, status, list);

  const message = (error) => {
    const known = {
      "invalid-pdf": label("Выберите корректный файл с расширением .pdf.", "Choose a valid .pdf file."),
      "pdf-too-large": label("Максимальный размер одного PDF — 16 МБ.", "The limit is 16 MB per PDF."),
      "pdf-library-full": label("Лимит библиотеки — 40 PDF или 64 МБ. Удалите ненужные копии.", "The library holds up to 40 PDFs or 64 MB. Remove unused copies."),
      "not-found": label("Эта копия уже удалена.", "This copy has already been removed."),
    };
    return Object.hasOwn(known, error?.message)
      ? known[error.message]
      : label("Не удалось выполнить операцию с локальной библиотекой PDF.", "The local PDF library operation failed.");
  };

  const refresh = async (notice = "") => {
    const records = await listPdfs();
    if (!section.isConnected) return;
    list.replaceChildren();
    status.textContent = notice || label(
      "Добавьте свой PDF, чтобы хранить и скачивать оригинал. Для печати откройте его в PDF-просмотрщике.",
      "Add a PDF to keep and download the original. Open it in your PDF viewer to print.",
    );
    for (const record of records) {
      const card = createEl("article", { className: "static-library-card" });
      const content = createEl("div", { className: "static-library-content" });
      content.append(
        createEl("span", { className: "library-badge is-personal", text: "PDF" }),
        createEl("h3", { text: record.name }),
        createEl("p", { text: `${(record.size / 1024).toFixed(1)} ${label("КБ", "kB")}` }),
      );
      const actions = createEl("div", { className: "preset-card-actions" });
      const download = createEl("button", {
        className: "secondary-button compact-button",
        text: label("Скачать оригинал", "Download original"),
        attrs: { type: "button" },
      });
      const remove = createEl("button", {
        className: "library-icon-button is-danger",
        text: label("Удалить", "Delete"),
        attrs: { type: "button" },
      });
      download.addEventListener("click", async () => {
        download.disabled = true;
        try {
          const blob = await getPdf(record.id);
          if (!blob) throw new Error("not-found");
          await downloadBlob({ blob, filename: record.name, mimeType: "application/pdf" });
        } catch (error) {
          status.textContent = message(error);
        } finally {
          download.disabled = false;
        }
      });
      remove.addEventListener("click", async () => {
        if (!window.confirm(label("Удалить копию PDF из библиотеки?", "Remove the PDF copy from this library?"))) return;
        remove.disabled = true;
        try {
          await removePdf(record.id);
          await refresh(label("Копия удалена.", "Copy removed."));
        } catch (error) {
          status.textContent = message(error);
          remove.disabled = false;
        }
      });
      actions.append(download, remove);
      card.append(content, actions);
      list.append(card);
    }
  };

  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    input.disabled = true;
    try {
      await addPdf(file);
      await refresh(label("PDF сохранён на этом устройстве.", "PDF saved on this device."));
    } catch (error) {
      status.textContent = message(error);
    } finally {
      input.value = "";
      input.disabled = false;
    }
  });
  refresh().catch((error) => { status.textContent = message(error); });
  return section;
}
