// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import icons from '../icons.json'
import { toPng } from '../utils/canvas'
import configService from './configurationService'

const size = 100
class IconService {
  private readonly svgs = new Map<string, string>()
  private readonly pngs = new Map<string, string>()
  private names: string[] | undefined

  public init (): void {
    const config = configService.getConfiguration()

    const iconsToImport: Record<string, string> = {
      ...icons,
      ...config.Icons
    }

    for (const key of Object.keys(iconsToImport)) {
      this.svgs.set(key, iconsToImport[key])
    }
  }

  // The icons that can be chosen, by the names they are stored with: those of the library without the style that
  // is taken first, and those of the configuration
  public getNames (): string[] {
    if (this.names == null) {
      const prefix = 'outlined_'
      const library = [...this.svgs.keys()].filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length))
      this.names = [...new Set([...Object.keys(configService.getConfiguration().Icons ?? {}), ...library])]
    }
    return this.names
  }

  public getSVG (icon: string): string {
    return this.getSVGInternal(icon)
  }

  public async getPNG (icon: string, color: string, icon2?: string, color2?: string, selectedColor?: string): Promise<string> {
    const key = icon + '-color-' + color + '-size-' + size + '-icon2-' + icon2 + '-color2-' + color2 + '-selected-' + selectedColor

    if (this.pngs.has(key)) {
      return this.pngs.get(key)!
    }

    const png = await toPng(this.getSVGInternal(icon), color, size, icon2 ? this.getSVGInternal(icon2) : undefined, color2, selectedColor)
    this.pngs.set(key, png)
    return png
  }

  private getSVGInternal (icon: string): string {
    if (!this.svgs.has(icon)) {
      for (const prefix of ['outlined', 'round', 'sharp']) {
        const test = prefix + '_' + icon
        if (this.svgs.has(test)) {
          this.svgs.set(icon, this.svgs.get(test)!)
          return this.svgs.get(test)!
        }
      }

      console.error(`Icon not found: "${icon}", Available icons`, this.svgs.keys())
      return this.svgs.get('filled_warning')!
    }

    return this.svgs.get(icon)!
  }
}

const iconService = new IconService()

export default iconService
