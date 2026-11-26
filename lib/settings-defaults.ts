import { brandConfig } from "@/brand.config";
import { SETTINGS_KEY } from "@/models/Settings";

/** Documento Settings con los valores de brand.config.ts (seed y "restablecer"). */
export function defaultSettingsDoc() {
  return {
    key: SETTINGS_KEY,
    brand: {
      name: brandConfig.name,
      tagline: brandConfig.tagline ?? "",
      wordmarkFont: brandConfig.wordmarkFont,
      useWordmark: false,
      logo: null,
    },
    colors: { ...brandConfig.colors },
    professional: { ...brandConfig.professional, cedula: brandConfig.professional.cedula ?? "" },
    micasOptions: [...brandConfig.micasOptions],
    printFooter: brandConfig.printFooter ?? "",
    printMode: brandConfig.printMode,
  };
}
