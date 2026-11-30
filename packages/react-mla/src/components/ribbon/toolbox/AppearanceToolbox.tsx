// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useTranslation } from 'react-i18next'
import type { LinkDashStyle } from '../../../interfaces/data-models'
import type { IShape, StrokeStyle } from '../../../interfaces/data-models/shape'
import viewService from '../../../services/viewService'
import useAppStore from '../../../store/app-store'
import useMainStore from '../../../store/main-store'
import { entityIcons, setEntityIcon, setIconColor, setLinkColor, setLinkStyle, setLinkWidth, setMarkColor } from '../../../utils/chart-actions'
import { DEFAULT_LINK_WIDTH } from '../../../utils/vis-data-utils'
import { DEFAULT_FONT_SIZE, DEFAULT_STROKE_WIDTH, FONT_SIZES, commonValue, fitText } from '../../chart/shapes/shape-render'
import ColorPalette from '../../common/ColorPalette'
import IconPicker from '../../common/IconPicker'
import RibbonMenuButtonGroup from '../RibbonMenuButtonGroup'
import RibbonMenuChoice from '../RibbonMenuChoice'
import RibbonMenuDivider from '../RibbonMenuDivider'
import RibbonMenuDropDownButton from '../RibbonMenuDropDownButton'
import RibbonMenuDropDownIconButton from '../RibbonMenuDropDownIconButton'
import RibbonMenuSection from '../RibbonMenuSection'
import StrokeMenu from '../StrokeMenu'

interface Props {
  show?: boolean
}

// Links and shapes name the styles of their lines differently
const LINK_STYLE: Record<StrokeStyle, LinkDashStyle> = { solid: 'LINE', dashed: 'DASHED', dotted: 'DOTTED' }
const STROKE_STYLE: Record<LinkDashStyle, StrokeStyle> = { LINE: 'solid', DASHED: 'dashed', DOTTED: 'dotted' }

// How the selected entities, links and shapes look. The outline is the line of a link and the edge of a shape
export default function AppearanceToolbox (props: Props) {
  const { t } = useTranslation()
  const theme = viewService.getTheme()
  const selectedEntities = useMainStore((state) => state.selectedEntities)
  const selectedLinks = useMainStore((state) => state.selectedLinks)
  const viewConfiguration = useAppStore((state) => state.currentViewConfiguration)
  const shapes = useMainStore((state) => state.shapes)
  const selectedShapeIds = useMainStore((state) => state.selectedShapeIds)
  const updateShapes = useMainStore((state) => state.updateShapes)

  const selectedShapes = shapes.filter(s => selectedShapeIds.includes(s.Id))
  const texts = selectedShapes.filter(s => s.Type === 'text')
  // A line has nothing to fill
  const filled = selectedShapes.filter(s => s.Type !== 'line')

  function change (of: IShape[], update: (shape: IShape) => IShape) {
    updateShapes(...of.map(update))
  }

  function setOutlineColor (color: string | undefined) {
    // A link is never see-through, so no outline gives it the colour it has by default
    setLinkColor(selectedLinks, color === 'transparent' ? undefined : color)
    change(selectedShapes, s => ({ ...s, StrokeColor: color }))
  }

  function setOutlineWidth (width: number) {
    setLinkWidth(selectedLinks, width)
    change(selectedShapes, s => ({ ...s, StrokeWidth: width }))
  }

  function setOutlineStyle (style: StrokeStyle) {
    setLinkStyle(selectedLinks, LINK_STYLE[style])
    change(selectedShapes, s => ({ ...s, StrokeStyle: style }))
  }

  if (props.show === false) {
    return null
  }

  const fontSize = commonValue(texts.map(s => s.FontSize ?? DEFAULT_FONT_SIZE))

  return <>
    <RibbonMenuSection title={t('appearance')} >
      <RibbonMenuDropDownButton disabled={selectedEntities.length === 0} label={t('icon')} iconName="outlined_switch_account">
        {(close) => <IconPicker large {...entityIcons(selectedEntities, viewConfiguration)} onSelect={(icon) => { close(); setEntityIcon(selectedEntities, icon) }} />}
      </RibbonMenuDropDownButton>
      <RibbonMenuButtonGroup>
        <RibbonMenuDropDownIconButton disabled={selectedEntities.length === 0} label={t('mark')} icon="outlined_category">
          <ColorPalette colors={theme.CustomContourColorPicklist} onSelect={(color) => { setMarkColor(selectedEntities, color) }} />
        </RibbonMenuDropDownIconButton>
        <RibbonMenuDropDownIconButton disabled={selectedEntities.length === 0} label={t('icon color')} icon="outlined_palette">
          <ColorPalette colors={theme.CustomIconColorPicklist} onSelect={(color) => { setIconColor(selectedEntities, color) }} />
        </RibbonMenuDropDownIconButton>
        <RibbonMenuDropDownIconButton disabled={selectedLinks.length === 0 && selectedShapes.length === 0} label={t('outline')} icon="border_color">
          <ColorPalette noReset noneLabel={t('no outline')} colors={theme.CustomContourColorPicklist} onSelect={setOutlineColor} />
          <StrokeMenu
            width={commonValue([...selectedShapes.map(s => s.StrokeWidth ?? DEFAULT_STROKE_WIDTH), ...selectedLinks.map(l => l.Width ?? DEFAULT_LINK_WIDTH)])}
            style={commonValue([...selectedShapes.map(s => s.StrokeStyle ?? 'solid'), ...selectedLinks.map(l => STROKE_STYLE[l.Style ?? 'LINE'])])}
            onWidth={setOutlineWidth}
            onStyle={setOutlineStyle}
          />
        </RibbonMenuDropDownIconButton>
      </RibbonMenuButtonGroup>
      <RibbonMenuButtonGroup>
        <RibbonMenuDropDownIconButton disabled={texts.length === 0} label={t('font color')} icon="format_color_text">
          <ColorPalette kind="text" noReset colors={theme.CustomContourColorPicklist} onSelect={(color) => { change(texts, s => ({ ...s, FontColor: color })) }} />
        </RibbonMenuDropDownIconButton>
        <RibbonMenuDropDownIconButton disabled={texts.length === 0} label={t('font size')} icon="format_size">
          <div className="m:py-1">
            {FONT_SIZES.map(size => (
              <RibbonMenuChoice key={size} selected={fontSize === size} onSelect={() => { change(texts, s => fitText({ ...s, FontSize: size })) }}>
                <span>{size}</span>
              </RibbonMenuChoice>
            ))}
          </div>
        </RibbonMenuDropDownIconButton>
        <RibbonMenuDropDownIconButton disabled={filled.length === 0} label={t('fill color')} icon="format_color_fill">
          <ColorPalette noReset noneLabel={t('no fill')} colors={theme.CustomContourColorPicklist} onSelect={(color) => { change(filled, s => ({ ...s, FillColor: color })) }} />
        </RibbonMenuDropDownIconButton>
      </RibbonMenuButtonGroup>
    </RibbonMenuSection>

    <RibbonMenuDivider />
  </>
}
