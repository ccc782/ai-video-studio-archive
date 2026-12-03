2import QtQuick
import QtQuick.Controls
import QtQuick.Window
import VipBiz

Item {
    id: root

    property VipIconViewModel iconViewModel: VipIconViewModel{}

    property bool isVip: false
    property bool isLimitFree: false
    property bool isTeams: false
    property bool active: true
    property bool svipEnabled: iconViewModel.svipEnabled
    visible: iconViewModel.showIcon && root.active && (isVip || isLimitFree || isTeams)
    onIsVipChanged: {
        console.log("onIsVipChanged:", isVip)
        iconViewModel.isVip = isVip
    }
    onIsLimitFreeChanged: {
        iconViewModel.isLimitFree = isLimitFree
    }
    onIsTeamsChanged: {
        iconViewModel.isTeams = isTeams
    }

    height: iconViewModel.iconSize.height
    width: iconViewModel.iconSize.width
    Loader {
        active: root.visible
        anchors.fill: parent
        sourceComponent: Image {
            asynchronous: true
            source: iconViewModel.iconSource
            sourceSize: iconViewModel.iconSourceSize
        }
    }
}
