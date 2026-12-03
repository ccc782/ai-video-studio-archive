Kimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import FunctionPanel

import VECreator
import GeneralBizUI
LVInfoDialog {
    id: root

    property string expirationDateInfo: "2022/05/20"

    deleteOnClose: false
    fixedHeight: 158
    fixedWidth: 352
    mainText: i18n.tr("pc_vip_expiration_reminder")
    subText: i18n.tr("pc_your_vip_will") + expirationDateInfo + i18n.tr("pc_vip_expires_and_lclick_renew")

    RowLayout {
        layoutDirection: LVSystemInfo.isWin ? Qt.LeftToRight : Qt.RightToLeft
        spacing: 8

        anchors {
            bottom: parent.bottom
            margins: 16
            right: parent.right
        }
        VETextButton {
            id: confirmBtn
            Accessible.name: {
                return VEQmlHelper.GetAutomationIDName(this);
            }
            height: 21
            textDefaultColor: LVColor.Black0
            title: i18n.tr("pc_renew_now")
            type: VECType.VETextButton_primary
            width: 72

            gradient: Gradient {
                orientation: Gradient.Horizontal

                GradientStop {
                    color: LVColor.VipYellowGL
                    position: 0.0
                }
                GradientStop {
                    color: LVColor.VipYellowGR
                    position: 1.0
                }
            }

            onClicked: {
                close();
                confirmBtnClicked();
            }

            Text {
                Accessible.description: parent.Accessible.name
            }
        }
        LVButton {
            id: secondaryBtn
            text: i18n.tr("cancel")
            width: 72

            onClicked: {
                root.close();
            }
        }
    }
}
