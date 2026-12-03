Limport QtQuick
import QtQuick.Controls
import FusionUI
import VECreator
import GeneralBizUI
import GeneralBiz
import VipBiz

VEAnimBaseButton {
    id: root

    property url switchOnIconSource: ""
    property url switchOffIconSource: ""
    property string vipIdentifier: ""
    defaultIconSource: checked ? switchOnIconSource : switchOffIconSource

    color: root.checked
                ? root.checkedBgColor
                : root.defaultColor
    
    vipIconComponent:VipFeatureIcon {
        id: vipLogo
        vipIdentifier: root.vipIdentifier
    }
}
