import Image from "next/image";

const FLAG_SRC: Record<string, string> = {
  Nigeria: "/compliance/flags/nigeria.svg",
  Ghana: "/compliance/flags/ghana.svg",
  Kenya: "/compliance/flags/kenya.svg",
};

const COUNTRY_CODE: Record<string, string> = {
  Nigeria: "NG",
  Ghana: "GH",
  Kenya: "KE",
  Rwanda: "RW",
  "Côte d'Ivoire": "CI",
  Egypt: "EG",
};

export function countryCode(country: string) {
  return COUNTRY_CODE[country] ?? country.slice(0, 2).toUpperCase();
}

export function CountryMark({
  country,
  className,
}: {
  country: string;
  className?: string;
}) {
  const src = FLAG_SRC[country];
  if (!src) {
    return (
      <span
        className={`inline-flex h-3.5 w-5 items-center justify-center rounded-[2px] bg-[#F2F4F7] text-[9px] font-semibold text-[#344054] ${className ?? ""}`}
      >
        {countryCode(country)}
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt=""
      width={20}
      height={14}
      className={`inline-block h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 ${className ?? ""}`}
    />
  );
}
