simport QtQuick
import VipBiz

Item {
    id: root

    property int tier: VipIconType.UNKNOWN
    property int status: VipIconType.UNOPENED
    property int usage: VipIconType.NORMAL
    property bool active: true

    readonly property var iconResource: {
        const revision = vipIconResolver.revision
        return vipIconResolver.resolveIdentityTierIcon(tier, status, usage)
    }

    implicitWidth: iconResource?.size.width ?? 0
    implicitHeight: iconResource?.size.height ?? 0
    visible: active && tier !== VipIconType.UNKNOWN && (iconResource?.source.length ?? 0) > 0

    function validateTier() {
        if (tier === VipIconType.UNKNOWN) {
            console.warn("VipIdentityTierIcon requires a concrete tier")
        }
    }

    Component.onCompleted: validateTier()
    onTierChanged: validateTier()

    Image {
        anchors.fill: parent
        asynchronous: true
        fillMode: Image.PreserveAspectFit
        opacity: root.enabled ? 1.0 : 0.4
        source: root.iconResource?.source ?? ""
        sourceSize: root.iconResource?.sourceSize ?? Qt.size(0, 0)
    }
}
