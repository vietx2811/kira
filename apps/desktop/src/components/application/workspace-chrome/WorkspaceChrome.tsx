import { useRef } from 'react'
import type React from 'react'
import {
  ArrowDownToLine,
  Box,
  FilePlus2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Lightbulb,
  ListTree,
  Network,
  Save,
  Settings,
  SlidersHorizontal,
  Workflow,
} from 'lucide-react'
import { Segmented } from '@/components/Segmented'
import { Button } from '@/components/base/buttons/button'
import { Tooltip } from '@/components/base/tooltip/tooltip'
import { UiKitPortalHost } from '@/kira/uikit/PortalHost'

type WorkspaceView = 'Canvas' | '3D' | 'Slides' | 'Outline'
type LibraryPanelMode = 'images' | 'ideas' | 'links' | 'canvas'

/**
 * Workspace chrome, PHA 4 Untitled UI migration (2026-09-17).
 *
 * The kit supplies the interaction primitives here: Button owns disabled,
 * keyboard, focus and pressed behavior, while Tooltip replaces the legacy
 * `title` attributes. The slim rail, the native-window drag region and the
 * canvas-relative placement deliberately stay local: Untitled UI does not
 * ship an app-navigation primitive in this checkout, and those constraints
 * are specific to KIRA's desktop canvas shell.
 */
type TFn = (key: string, vars?: Record<string, string>) => string

export function WorkspaceChrome({
  activeView,
  isLibraryCollapsed,
  isSettingsOpen,
  isTauriRuntime,
  libraryPanelMode,
  saveLabel,
  setActiveView,
  viewLabels,
  t,
  onImportProject,
  onNewProject,
  onOpenProject,
  onOpenSettings,
  onSaveProject,
  onLibraryPanelModeChange,
  onToggleLibrary,
  onWindowDrag,
  onWindowMaximize,
}: {
  activeView: WorkspaceView
  isLibraryCollapsed: boolean
  isSettingsOpen: boolean
  isTauriRuntime: boolean
  libraryPanelMode: LibraryPanelMode
  saveLabel: string
  setActiveView: (view: WorkspaceView) => void
  viewLabels: Record<WorkspaceView, string>
  t: TFn
  onImportProject: (file: File) => void
  onNewProject: () => void
  onOpenProject: () => void
  onOpenSettings: () => void
  onSaveProject: () => void
  onLibraryPanelModeChange: (mode: LibraryPanelMode) => void
  onToggleLibrary: () => void
  onWindowDrag: (event: React.PointerEvent<HTMLElement>) => void
  onWindowMaximize: (event: React.MouseEvent<HTMLElement>) => void
}) {
  const importInput = useRef<HTMLInputElement>(null)
  const views: { label: WorkspaceView; icon: typeof Network }[] = [
    { label: 'Canvas', icon: Network },
    { label: '3D', icon: Box },
    { label: 'Slides', icon: FileText },
    { label: 'Outline', icon: ListTree },
  ]
  const sources: { mode: LibraryPanelMode; label: string; icon: typeof ImageIcon }[] = [
    { mode: 'images', label: t('library.panel.images'), icon: ImageIcon },
    { mode: 'ideas', label: t('library.panel.ideas'), icon: Lightbulb },
    { mode: 'links', label: t('library.panel.links'), icon: Workflow },
    // bố cục 2026-11-10: Canvas Info moved off the topbar's own button
    // (SlidersHorizontal, formerly "Open project settings") into this same
    // rail group, as a fourth library-drawer panel mode.
    { mode: 'canvas', label: t('library.panel.canvas'), icon: SlidersHorizontal },
  ]

  return (
    <UiKitPortalHost className="kira-uikit workspace-chrome-uikit-host">
      <header
        className="topbar"
        data-tauri-drag-region
        onDoubleClick={onWindowMaximize}
        onPointerDown={onWindowDrag}
      >
        {/* This remains a radio picker rather than ARIA Tabs: Canvas/3D/
            Slides/Outline are mutually exclusive modes that unmount their
            content, not persistent panels. The kit has no equivalent radio
            segmented control, so KIRA's shared accessible one stays here. */}
        <Segmented
          className="content-view-switch"
          ariaLabel="View"
          variant="radio"
          value={activeView}
          onChange={setActiveView}
          options={views.map(({ label, icon: Icon }) => ({
            value: label,
            ariaLabel: viewLabels[label],
            tooltip: viewLabels[label],
            label: <Icon size={16} aria-hidden="true" />,
          }))}
        />

      </header>

      <aside
        className="system-sidebar"
        data-tauri-drag-region
        aria-label={t('workspace.aria')}
        onDoubleClick={onWindowMaximize}
        onPointerDown={onWindowDrag}
      >
        <div className="system-sidebar-top" data-tauri-drag-region>
          <div className="brand-mark sidebar-brand" data-tauri-drag-region>
            <img src="/kira-icon.png" alt="" />
          </div>
        </div>

        <div className="sidebar-source-group" aria-label={t('workspace.contentSources')}>
          {sources.map(({ mode, label, icon: Icon }) => {
            const selected = !isLibraryCollapsed && libraryPanelMode === mode
            return (
              <Tooltip key={mode} title={selected ? t('workspace.closePanel', { label }) : t('workspace.openPanel', { label })} placement="right" delay={200}>
                <Button
                  className={[
                    'workspace-chrome-button p-0!',
                    selected ? 'is-selected bg-primary_hover text-secondary' : '',
                  ].filter(Boolean).join(' ')}
                  color="tertiary"
                  size="xs"
                  iconLeading={Icon}
                  aria-label={selected ? t('workspace.closePanel', { label }) : t('workspace.openPanel', { label })}
                  aria-pressed={selected}
                  onPress={() => {
                    if (selected) {
                      onToggleLibrary()
                      return
                    }
                    onLibraryPanelModeChange(mode)
                    if (isLibraryCollapsed) onToggleLibrary()
                  }}
                />
              </Tooltip>
            )
          })}
        </div>

        <div className="sidebar-app-actions" aria-label={t('workspace.fileActions')}>
          <Tooltip title={t('workspace.import')} placement="right" delay={200}>
            <Button
              className="workspace-file-button p-0!"
              color="tertiary"
              size="xs"
              iconLeading={ArrowDownToLine}
              aria-label={t('workspace.importProject')}
              onPress={() => importInput.current?.click()}
            />
          </Tooltip>
          <input
            ref={importInput}
            aria-label={t('workspace.importProjectFile')}
            className="file-input"
            accept="application/json"
            type="file"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onImportProject(file)
              event.target.value = ''
            }}
          />
          <div className="workspace-file-actions" aria-label={t('workspace.fileTools')}>
            {[
              { label: t('workspace.new'), icon: FilePlus2, onPress: onNewProject, isDisabled: false },
              { label: t('workspace.open'), icon: FolderOpen, onPress: onOpenProject, isDisabled: !isTauriRuntime },
              { label: saveLabel, icon: Save, onPress: onSaveProject, isDisabled: false },
            ].map(({ label, icon, onPress, isDisabled }) => (
              <Tooltip key={label} title={label} placement="right" delay={200} isDisabled={isDisabled}>
                <Button
                  className="workspace-file-button p-0!"
                  color="tertiary"
                  size="xs"
                  iconLeading={icon}
                  aria-label={label}
                  isDisabled={isDisabled}
                  onPress={onPress}
                />
              </Tooltip>
            ))}
          </div>
          <Tooltip title={t('workspace.settings')} placement="right" delay={200}>
            <Button
              className={[
                'workspace-file-button workspace-settings-button p-0!',
                isSettingsOpen ? 'is-selected bg-primary_hover text-secondary' : '',
              ].filter(Boolean).join(' ')}
              color="tertiary"
              size="xs"
              iconLeading={Settings}
              aria-label={t('workspace.openSettings')}
              aria-pressed={isSettingsOpen}
              onPress={onOpenSettings}
            />
          </Tooltip>
        </div>
      </aside>
    </UiKitPortalHost>
  )
}
