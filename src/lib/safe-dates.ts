/**
 * Rede de proteção para datas inválidas: um registro com data vazia ou quebrada não pode derrubar
 * a página inteira ("Invalid time value"). Mostra "—" no lugar e avisa no console qual código pediu.
 */
let installed = false;

export function installSafeDates() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const warn = (what: string) =>
    console.warn(
      `[datas] ${what} com data inválida`,
      new Error().stack?.split("\n").slice(2, 5).join(" | "),
    );

  const proto = Intl.DateTimeFormat.prototype;
  const fmtDesc = Object.getOwnPropertyDescriptor(proto, "format");
  if (fmtDesc?.get) {
    const getFormat = fmtDesc.get;
    Object.defineProperty(proto, "format", {
      configurable: true,
      get() {
        const real = getFormat.call(this) as (d?: Date | number) => string;
        return (d?: Date | number | string) => {
          if (d !== undefined && Number.isNaN(new Date(d as Date).getTime())) {
            warn("Intl.format");
            return "—";
          }
          return real(d as Date);
        };
      },
    });
  }
  const parts = proto.formatToParts;
  proto.formatToParts = function (d?: Date | number) {
    if (d !== undefined && Number.isNaN(new Date(d).getTime())) {
      warn("Intl.formatToParts");
      return parts.call(this, Date.now());
    }
    return parts.call(this, d);
  };
  const iso = Date.prototype.toISOString;
  Date.prototype.toISOString = function () {
    if (Number.isNaN(this.getTime())) {
      warn("toISOString");
      return iso.call(new Date());
    }
    return iso.call(this);
  };
}
