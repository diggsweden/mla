// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import type { IImportEntity } from '../../../interfaces/configuration'
import type { ImportFile } from '../../../utils/import/read'
import { EntityMapping, Unused } from './MapParts'
import { type Draft, unusedColumns } from './template-draft'

interface Props {
  draft: Draft
  file: ImportFile
  onChange: (entity: IImportEntity) => void
}

// The second step of a template for things: a thing of one type on each row
export default function EntityStep (props: Props) {
  return <div className="m:grid m:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] m:gap-5">
    <EntityMapping part="Entity" entity={props.draft.entity} file={props.file} onChange={props.onChange} />
    <Unused columns={unusedColumns(props.draft, props.file)} />
  </div>
}
