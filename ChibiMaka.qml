import QtQuick

Item {
    id: root

    required property var makaState
    property real size: 112
    property string character: "cc"
    property string spritePath: ""

    readonly property bool isCustomSprite: spritePath && spritePath.length > 0
    readonly property string mode: makaState ? makaState.mode : "idle"
    readonly property var rig: makaState && makaState.rig ? makaState.rig : null
    readonly property bool isChasing: mode === "chasing"
    readonly property bool isSprinting: mode === "sprinting"
    readonly property bool isMoving: isChasing || isSprinting
    readonly property bool isArrived: mode === "arrived"
    readonly property real facing: makaState ? makaState.facing : 1
    readonly property real yaw: rig ? rig.yaw : 0
    readonly property real absYawDeg: Math.abs(yaw) * 180.0 / Math.PI
    readonly property string yawBucket: {
        if (absYawDeg < 22.5) return "front"
        if (absYawDeg < 67.5) return "front34"
        if (absYawDeg < 112.5) return "side"
        if (absYawDeg < 157.5) return "back34"
        return "back"
    }
    readonly property real walkPhase: makaState ? makaState.walkPhase : 0
    readonly property real airborne: rig ? Math.max(0, -rig.hipY * 8.0) : 0
    readonly property real bounce: makaState ? makaState.bobY : 0
    readonly property string resolvedCharacter: character === "maka" ? "maka" : "cc"
    readonly property bool isDirectional3D: resolvedCharacter === "cc" && isMoving
    readonly property real spriteXScale: {
        if (isDirectional3D) {
            if (yawBucket === "front" || yawBucket === "back") return 1
            return yaw < 0 ? -1 : 1
        }
        return facing < 0 ? -1 : 1
    }
    readonly property string animClipName: {
        if (mode === "chasing") return isDirectional3D ? ("walk-" + yawBucket) : "walk"
        if (mode === "sprinting") return isDirectional3D ? ("sprint-" + yawBucket) : "sprint"
        if (mode === "arrived") return "arrived"
        if (mode === "blocked") return "blocked"
        if (mode === "napping") return resolvedCharacter === "cc" ? "napping" : "idle"
        return "idle"
    }
    readonly property url animSource: Qt.resolvedUrl("assets/" + resolvedCharacter + "/" + animClipName + ".webp")
    readonly property string resolvedCustomSource: isCustomSprite
        ? (spritePath.startsWith("file://") ? spritePath : "file://" + spritePath)
        : ""

    width: size * 0.78
    height: size

    Rectangle {
        id: shadow
        anchors.horizontalCenter: parent.horizontalCenter
        y: root.height - 6
        width: root.size * Math.max(0.26, 0.44 - root.airborne * 0.14)
        height: Math.max(6, root.size * 0.072)
        radius: height * 0.5
        color: Qt.rgba(0, 0, 0, Math.max(0.14, 0.34 - root.airborne * 0.14))
    }

    Repeater {
        model: root.isMoving ? (root.isSprinting ? 4 : 3) : 0
        delegate: Rectangle {
            required property int index
            readonly property real phase: ((root.walkPhase / (Math.PI * 2)) + index * 0.27) % 1.0
            readonly property real trailDir: root.facing > 0 ? -1 : 1
            readonly property real puffSize: (root.isSprinting ? 9.0 : 6.0) * (root.size / 112.0) * (1.0 - phase * 0.55)

            width: puffSize
            height: puffSize
            radius: puffSize * 0.5
            color: Qt.rgba(0.95, 0.94, 0.92, (1.0 - phase) * (root.isSprinting ? 0.58 : 0.38))
            x: root.width * 0.5 + trailDir * (14 + phase * (root.isSprinting ? 34 : 22)) - width * 0.5
            y: root.height - 8 - phase * 10 - height * 0.5
        }
    }

    Repeater {
        model: root.isSprinting ? 3 : 0
        delegate: Rectangle {
            required property int index
            readonly property real phase: ((root.walkPhase * 0.55) + index * 0.33) % 1.0
            readonly property real trailDir: root.facing > 0 ? -1 : 1

            width: (root.size * 0.24) * (0.65 + 0.35 * (1.0 - phase))
            height: Math.max(1.5, root.size * 0.018)
            radius: height * 0.5
            color: Qt.rgba(0.96, 0.98, 1.0, (1.0 - phase) * 0.6)
            x: root.width * 0.5 + trailDir * (root.width * 0.48 + phase * 22) - (trailDir < 0 ? width : 0)
            y: root.height * (0.28 + index * 0.2)
        }
    }

    AnimatedImage {
        id: makaAnim
        visible: !root.isCustomSprite
        anchors.horizontalCenter: parent.horizontalCenter
        y: root.height - height + root.size * 0.04
        width: root.size * (200.0 / 256.0)
        height: root.size * (290.0 / 256.0)
        source: root.animSource
        playing: visible
        cache: true
        smooth: true
        mipmap: true
        fillMode: Image.PreserveAspectFit
        transformOrigin: Item.Bottom
        transform: Scale {
            origin.x: makaAnim.width * 0.5
            origin.y: makaAnim.height
            xScale: root.spriteXScale
            yScale: 1
        }
    }

    Image {
        visible: root.isCustomSprite
        anchors.horizontalCenter: parent.horizontalCenter
        y: root.bounce
        width: root.size * 0.56
        height: root.size
        source: root.resolvedCustomSource
        fillMode: Image.PreserveAspectFit
        smooth: true
        mipmap: true
        transformOrigin: Item.Bottom
        transform: Scale {
            origin.x: root.size * 0.28
            origin.y: root.size
            xScale: root.facing < 0 ? -1 : 1
            yScale: 1
        }
    }
}
