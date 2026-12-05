import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import "lib/config.mjs" as Cfg

ShellRoot {
    id: root

    readonly property string xdgConfig: Quickshell.env("XDG_CONFIG_HOME")
    readonly property string configPath: (xdgConfig && xdgConfig.length > 0
        ? xdgConfig
        : Quickshell.env("HOME") + "/.config") + "/lun-visualizer/config.json"

    property var config: Cfg.normalizeConfig(null, null)

    function tryParse(rawText) {
        if (!rawText || rawText.trim().length === 0) {
            return null
        }
        try {
            return JSON.parse(rawText)
        } catch (e) {
            return null
        }
    }

    FileView {
        id: configFile
        path: root.configPath
        watchChanges: true
        onFileChanged: reload()
        onLoaded: {
            root.config = Cfg.normalizeConfig(root.tryParse(text()), root.config)
        }
        onLoadFailed: {
            root.config = Cfg.normalizeConfig(null, root.config)
        }
    }

    Variants {
        model: Quickshell.screens.filter(s => s.name === root.config.screen)
        delegate: PanelWindow {
            id: panelWindow
            required property var modelData
            readonly property bool isFull: root.config.geometry === "full"

            screen: modelData
            WlrLayershell.layer: WlrLayer.Bottom
            WlrLayershell.namespace: "lun-visualizer"
            WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
            exclusionMode: ExclusionMode.Ignore
            color: "black"
            mask: Region {}

            anchors {
                top: true
                left: true
                right: isFull
                bottom: isFull
            }

            margins {
                left: isFull ? 0 : root.config.geometry.x
                top: isFull ? 0 : root.config.geometry.y
            }

            implicitWidth: isFull ? 0 : root.config.geometry.width
            implicitHeight: isFull ? 0 : root.config.geometry.height

            Visualizer {
                anchors.fill: parent
                config: root.config
            }
        }
    }
}
