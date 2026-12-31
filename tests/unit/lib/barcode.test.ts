import { describe, expect, it } from "vitest";
import { parseBarcode } from "@/lib/utilities/barcode";

const read = (text: string, options?: { isUpcE: boolean }) => {
  const parsed = parseBarcode(text, options);
  return parsed.ok ? parsed.barcode : parsed.problem;
};

describe("parseBarcode", () => {
  it("keeps EAN-13 and EAN-8 as they are", () => {
    expect(read("4006381333931")).toBe("4006381333931");
    expect(read("96385074")).toBe("96385074");
  });

  it("turns a UPC into the EAN-13 it stands for, so both match", () => {
    expect(read("036000291452")).toBe("0036000291452");
    expect(read("0036000291452")).toBe("0036000291452");
  });

  it("ignores the gaps people type", () => {
    expect(read(" 0 36000-29145 2 ")).toBe("0036000291452");
  });

  // Each last digit puts the missing zeros somewhere else.
  it.each([
    ["04252614", "0042100005264"],
    ["01234133", "0012300000413"],
    ["01234543", "0012340000053"],
    ["01234565", "0012345000065"],
  ])("expands UPC-E %s", (short, full) => {
    expect(read(short, { isUpcE: true })).toBe(full);
  });

  it("works out which kind eight typed digits are", () => {
    expect(read("04252614")).toBe("0042100005264");
  });

  it("notices a mistyped digit", () => {
    expect(read("4006381333932")).toBe("wrong_check_digit");
    expect(read("4006381333913")).toBe("wrong_check_digit");
  });

  it.each(["", "12345", "40063813339310000", "bananas", "400638133393a"])("refuses %j", (text) => {
    expect(read(text)).toBe("not_a_barcode");
  });

  it("refuses labels a store prints for one piece of cheese", () => {
    expect(read("212345012345")).toBe("store_label");
    expect(read("2001234512343")).toBe("store_label");
  });
});
