// SPDX-FileCopyrightText: 2024 Skatteverket - Swedish Tax Agency
//
// SPDX-License-Identifier: EUPL-1.2

import useSearchStore from '../../store/search-state'
import configService from '../../services/configurationService'
import { Item } from '../common/menu-parts'
import { useTranslation } from 'react-i18next'
import HeaderMenu from './HeaderMenu'

// The menu Tillägg in the header: what the plugins of the configuration add. It is left out when there is none.
// There are only imports, so the menu has no headings
function ExtensionsMenu () {
  const { t } = useTranslation()
  const setImportTool = useSearchStore(state => state.setImportTool)

  // An import is made by a plugin when a function of the plugin reads the file
  const imports = configService.getImportServices().filter(i => i.TransformFunction != null)
  if (imports.length === 0) {
    return null
  }

  return <div className="m:relative m:self-center">
    <HeaderMenu label={t('extensions')}>
      {run => <>
        {imports.map(e => (
          <Item key={e.Id} icon={e.Icon ?? 'upload_file'} label={e.Name} title={e.Description} onClick={run(() => { setImportTool(e.Id) })} />
        ))}
      </>}
    </HeaderMenu>
  </div>
}

export default ExtensionsMenu
