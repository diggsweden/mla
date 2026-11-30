// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import { useTranslation } from 'react-i18next'
import type { ShapeType } from '../../../interfaces/data-models/shape'
import useAppStore from '../../../store/app-store'
import RibbonMenuDivider from '../RibbonMenuDivider'
import RibbonMenuSection from '../RibbonMenuSection'
import RibbonShapeButton from '../RibbonShapeButton'

interface Props {
  show?: boolean
}

// The tools that draw shapes on the chart
export default function ShapeToolbox (props: Props) {
  const { t } = useTranslation()
  const shapeTool = useAppStore((state) => state.shapeTool)
  const setShapeTool = useAppStore((state) => state.setShapeTool)

  // The tool is for one shape, and pressing the button of the tool again puts it away
  function selectTool (type: ShapeType) {
    setShapeTool(shapeTool === type ? undefined : type)
  }

  if (props.show === false) {
    return null
  }

  return <>
    <RibbonMenuSection title={t('shapes')}>
      <RibbonShapeButton shapeType="text" iconName="format_shapes" label={t('textbox')} active={shapeTool === 'text'} onClick={() => { selectTool('text') }} />
      <RibbonShapeButton shapeType="rectangle" iconName="rectangle" label={t('rectangle')} active={shapeTool === 'rectangle'} onClick={() => { selectTool('rectangle') }} />
      <RibbonShapeButton shapeType="ellipse" iconName="circle" label={t('ellipse')} active={shapeTool === 'ellipse'} onClick={() => { selectTool('ellipse') }} />
      <RibbonShapeButton shapeType="line" iconName="horizontal_rule" label={t('line')} active={shapeTool === 'line'} onClick={() => { selectTool('line') }} />
    </RibbonMenuSection>
    <RibbonMenuDivider />
  </>
}
