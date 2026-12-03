\import QtQuick
import QtQuick.Layouts
import MaterialPanel
import VECreator
import GeneralBizUI
import GeneralBiz
import FusionUI


LVCollectionExtendView {
    id: root
    anchors {
        left: parent ? parent.left : undefined
        right: parent ? parent.right : undefined
        leftMargin: 12
        rightMargin: 12
    }
    color: LVColor.Clear
    height: 26
    Rectangle{
        id: copyrightScroll
        anchors.fill: parent
        radius: 4
        color: LVColor.White0A
        RowLayout {
            id: copyrightContent
            anchors.fill: parent
            spacing: 0
            Image {
                source: "qrc:/MaterialPanel/resource/Base/tuchong_Copyright.svg"
                Layout.preferredWidth: 14
                Layout.preferredHeight: 16
                Layout.alignment: Qt.AlignVCenter
                Layout.leftMargin: 5
                width: 14
                height: 16
                sourceSize: Qt.size(14, 16)
            }

            VEScrollText {
                Layout.preferredWidth: maxWidth
                Layout.alignment: Qt.AlignVCenter
                Layout.leftMargin: 5
                maxWidth: copyrightScroll.width - 5 - 14 - 5 - 21 - 7 - 10
                height: contentHeight
                duration: (insufficientWidth) * 50 // 词条滚动速度（值越大，滚动越慢）
                text: CAPCUT ? (VECContext.copywritingABTest() ? i18n.tr("pc_new_infringement_avoid"):i18n.tr("adobe_material_exported_second")) : (CommercialMaterialUtil.commercialMaterialNewUI ? i18n.tr("jianying_commercial_info_notice1") : i18n.tr("pc_material_copyright_no_output_before_edit"))
                color: LVColor.Grey3
                textComponet.font: LVFont.OverlineRegular10
                textComponet.lineHeight: 14
                textComponet.lineHeightMode: Text.FixedHeight
                textComponet.verticalAlignment: Text.AlignVCenter
                onVisibleChanged: {
                    if(visible && allowAutoScroll) {
                        autoScroll = true
                        allowAutoScroll = false
                    }
                }
            }

            Image {
                source: "qrc:/GeneralBizUI/resources/controls/dialog/close.svg"
                Layout.preferredWidth: 7
                Layout.preferredHeight: 7
                Layout.alignment: Qt.AlignVCenter
                Layout.leftMargin: 21
                Layout.rightMargin: 100
                sourceSize: Qt.size(7, 7)

                MouseArea{
                    anchors.fill: parent
                    onClicked: {
                        MaterialCopyRightViewModel.ForbidShowCopyrightText()
                        copyrightScroll.visible = false
                    }
                }
            }
        }
    }
}
