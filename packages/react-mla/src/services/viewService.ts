// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { freeze } from 'immer'
import { t } from 'i18next'
import { type IThemeConfiguration } from '../interfaces/configuration/theme-configuration'
import type { IBaseViewConfiguration, IRuleConfiguration, IViewConfiguration } from '../interfaces/configuration/view-configuration'
import type { IBase, IChartBase, IEntity } from '../interfaces/data-models'
import configService, { type PropertyAndConfiguration } from './configurationService'
import iconService from './iconService'
import { toDateAndTimeString } from '../utils/date'
import { DateTime } from 'luxon'

import * as global from '../global.json'

export interface IIcon {
  id: string
  selected: string
  unselected: string
}

export type LabelType = 'short' | 'long' | 'chart'

class ViewService {
  private configurations = [] as IViewConfiguration[]
  private defaultViewConfiguration = {} as Record<string, IBaseViewConfiguration>

  private theme = defaultTheme
  // The view of the types that the user has selected, they replace the default view
  private selectedViews = {} as Record<string, IBaseViewConfiguration>

  public init (): void {
    const config = configService.getConfiguration()
    this.configurations = config.Display
    this.theme = { ...this.theme, ...config.Theme }

    const r = document.querySelector<HTMLElement>(':root')
    if (r == null) {
      throw new Error('Could not find document root')
    }
    // Update CSS variables
    r.style.setProperty('--color-mla-primary', this.theme.Primary)
    r.style.setProperty('--color-mla-secondary', this.theme.Secondary)
    r.style.setProperty('--color-mla-icon', this.theme.Icon)

    // Create configurations
    const defaultConfig = this.configurations.find(c => c.Id === 'default')
    if (defaultConfig == null) {
      throw new Error('The view configuration with the id default is missing')
    }

    defaultConfig.Show.forEach(obj => {
      if (obj.Icon == null) {
        obj.Icon = 'default'
      }

      if (obj.Color == null) {
        obj.Color = this.theme.Icon
      }
    })

    this.defaultViewConfiguration = freeze(defaultConfig.Show.reduce<Record<string, IBaseViewConfiguration>>(function (map, obj) {
      map[obj.TypeId] = obj
      return map
    }, {}))
  }

  public setSelectedViews (views: Record<string, IBaseViewConfiguration>): void {
    this.selectedViews = views
  }

  // The icons of the entities are drawn once and kept
  public async preloadIcons (): Promise<void> {
    for (const entityType of configService.getConfiguration().Domain.EntityTypes) {
      const view = this.getView(entityType.TypeId)
      await iconService.getPNG(view.Icon, view.Color)
      await iconService.getPNG(view.Icon, view.Color, undefined, undefined, this.theme.Primary)
    }
  }

  public getRule (entity: IChartBase, viewConfiguration: IViewConfiguration): IRuleConfiguration | undefined {
    const entityRules = viewConfiguration.Rules?.filter(e => e.TypeId === entity.TypeId)
    if (entityRules == null) {
      return
    }
    const propertyRules = entityRules.flatMap(x => x.PropertyTypeId.split('|').map(s => {
      return {
        ...x,
        PropertyTypeId: s
      }
    })) satisfies IRuleConfiguration[]

    return propertyRules.find(x => this.getPropertyPlainValue(entity, x.PropertyTypeId) === x.Equals)
  }

  // The icon of an entity: a rule decides first, then the icon the user chose, then the one of its type
  public getEntityIcon (entity: IEntity, viewConfiguration: IViewConfiguration): string {
    return this.getRule(entity, viewConfiguration)?.Icon ?? entity.Icon ?? this.getView(entity.TypeId, entity.GlobalType).Icon
  }

  public async getIconByRule (entity: IEntity, viewConfiguration: IViewConfiguration): Promise<IIcon | undefined> {
    const view = this.getView(entity.TypeId, entity.GlobalType)
    const configurationRule = this.getRule(entity, viewConfiguration)
    const icon = this.getEntityIcon(entity, viewConfiguration)
    const shadeColor = entity.Color ?? configurationRule?.Color ?? view.Color
    return icon === undefined
      ? undefined
      : {
        id: `${icon}${shadeColor}${entity.MarkIcon}${entity.MarkColor}`,
        selected: await iconService.getPNG(icon, shadeColor, entity.MarkIcon, entity.MarkColor, this.theme.Primary),
        unselected: await iconService.getPNG(icon, shadeColor, entity.MarkIcon, entity.MarkColor)
      }
  }

  public getConfiguration (): IViewConfiguration[] {
    return this.configurations
  }

  public getTheme (): IThemeConfiguration {
    return this.theme
  }

  public getDefaultView (TypeId: string, GlobalType?: string): IBaseViewConfiguration {
    const defaultView = (
      this.defaultViewConfiguration[TypeId] ??
      global.Entities.find(x => x.GlobalType == GlobalType) ?? 
      global.Links.find(x => x.GlobalType == GlobalType)
     )


    if (defaultView == null) {
      throw new Error(TypeId + ' - ' + GlobalType + ' view is not mapped')
    }

    return defaultView
  }

  public getView (TypeId: string, GlobalType? :string): IBaseViewConfiguration {
    return { ...this.getDefaultView(TypeId, GlobalType), ...this.selectedViews[TypeId] }
  }

  public getLabels (thing: IChartBase): { LabelShort: string, LabelLong: string, LabelChart: string } {
    return {
      LabelShort: this.getShortName(thing),
      LabelLong: this.getLongName(thing),
      LabelChart: this.getChartName(thing)
    }
  }

  public getLongName (thing: IChartBase): string {
    return this.getLabel(thing, 'long')
  }

  public getShortName (thing: IChartBase): string {
    return this.getLabel(thing, 'short')
  }

  public getChartName (thing: IChartBase): string {
    return this.getLabel(thing, 'chart')
  }

  public getAttributes (thing: IChartBase): Array<{ text: string, color: string }> {
    const result = [] as Array<{ text: string, color: string }>
    const config = configService.getEntityConfiguration(thing.TypeId, thing.GlobalType) ?? configService.getLinkConfiguration(thing.TypeId, thing.GlobalType)
    if (config == null) {
      throw new Error('Configuration missing: ' + thing.TypeId + " - " + thing.GlobalType)
    }

    if (config.Attributes) {
      for (const a of config.Attributes) {
        const property = thing.Properties.find(x => x.TypeId === a.PropertyTypeId)
        const propertyConfiguration = config.Properties.find(x => x.TypeId === a.PropertyTypeId)
        if (propertyConfiguration == null) {
          throw new Error('PropertyConfiguration missing: ' + a.PropertyTypeId)
        }
        const value = this.getValue({ property, propertyConfiguration })

        if (a.Regex && value !== a.Regex) {
          continue
        }

        result.push({ text: (a.ShowName ? (propertyConfiguration.Name + ' ') : '') + (a.ShowValue !== false ? value : ''), color: a.Color ?? 'black' })
      }
    }

    return result
  }

  private getLabel (thing: IChartBase, labelType: LabelType) {
    const props = this.getView(thing.TypeId, thing.GlobalType)
    const config = configService.getProperties(thing)

    function getTemplate () {
      switch (labelType) {
        case 'short': return props.LabelShort
        case 'long': return props.LabelLong ?? props.LabelShort
        case 'chart': return props.LabelChart ?? props.LabelShort
      }
    }

    const template = getTemplate();

    let temp = ''
    let result = ''
    let extractingPropertyTypeId = false
    let propertyTypeId = ''
    for (let i = 0; i < template.length; i++) {
      if (template[i] === '{') {
        propertyTypeId = ''
        extractingPropertyTypeId = true
      } else if (template[i] === '}') {
        extractingPropertyTypeId = false

        let value: string | undefined
        let propertyAndConfiguration: PropertyAndConfiguration | undefined
        switch (propertyTypeId) {
          case 'DateFrom':
            value = toDateAndTimeString(thing.DateFrom) ?? ''
            break
          case 'DateTo':
            value = toDateAndTimeString(thing.DateTo) ?? ''
            break
          default:
            propertyAndConfiguration = config.find(e => 
              e.propertyConfiguration.TypeId === propertyTypeId || e.propertyConfiguration.GlobalType === propertyTypeId
            )
            if (propertyAndConfiguration) {
              value = this.getValue(propertyAndConfiguration) ?? ''
            }
            break
        }

        if (value) {
          result += temp + value
        }
        temp = ''
      } else if (extractingPropertyTypeId) {
        propertyTypeId += template[i]
      } else {
        temp += template[i]
      }
    }

    if (result != '') {
      result += temp
    }

    if (result === '') {
      result = configService.getTypeName(thing)
    }

    return result.trim();
  }

  public getPropertyPlainValue (thing: IBase, propTypeId: string): string | boolean | number | undefined {
    const prop = thing.Properties.find(p => p.TypeId === propTypeId);
    if (prop) {
      return prop?.Value
    }

    return undefined
  }

  public getPropertyValue (thing: IBase, propTypeId: string): string | undefined {
    const config = configService.getProperties(thing)
    const propertyConfig = config.find(x => x.propertyConfiguration?.TypeId === propTypeId)
    if (propertyConfig == null) {
      throw new Error(`No configuration for ${thing.TypeId} : ${propTypeId}`)
    }

    const value = this.getValue(propertyConfig)
    return value?.toString()
  }

  private getValue (conf: PropertyAndConfiguration): string | undefined {
    if (conf?.propertyConfiguration.FieldType === 'Select') {
      return conf.propertyConfiguration.FieldOptions?.find(opt => opt.Value === (conf.property?.Value ?? '0'))?.Name ?? ''
    }

    if (conf?.propertyConfiguration.FieldType === 'Date') {
      // A date without a time zone is a local date
      return conf.property?.Value ? toDateAndTimeString(DateTime.fromISO(conf.property?.Value?.toString())) : ''
    }

    if (conf?.propertyConfiguration.FieldType === 'Boolean') {
      return conf.property?.Value === true || conf.property?.Value === 'true' ? t('yes') : t('no')
    }

    return conf.property?.Value?.toString()
  }
}

const defaultTheme = {
  Primary: '#64748b',
  Secondary: '#94a3b8',
  Icon: '#64748b'
} satisfies IThemeConfiguration

const viewService = new ViewService()

export default viewService
