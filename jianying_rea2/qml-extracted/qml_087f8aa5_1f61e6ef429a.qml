fimport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import FusionUI

import VECreator
import TemplatePublish
import GeneralBizUI
import MaterialPanel
LVModalDialog  {
    id: root
    width: 464
    height: playerWraper.height + columnLayout.height
    property TrackingReportHelper trackingReportHelper: TrackingReportHelper{}
    property LocalMediaSearchViewModel viewModel: null
    property string guideImageSrc: "qrc:/MaterialPanel/resource/Media/CloudSearchGuide.webp"
    property string guideText: ""

    Rectangle {
        id: playerWraper
        anchors {
            left: parent.left
            right: parent.right
        }

        height: 197
        color: LVColor.Black5

        Image {
            id: playerImage
            anchors.fill: parent
            source: root.guideImageSrc  // 静态图片的路径
            fillMode: Image.PreserveAspectFit  // 保持图片比例
        }
    }

    ColumnLayout {
        id: columnLayout
        x: 24
        y: playerWraper.height
        width: parent.width - 48
        spacing: 0

        Item {
            Layout.preferredWidth: parent.width
            Layout.preferredHeight: 24
        }
        Text {
            id: title
            text: i18n.tr("material_search_intelligent_main_title_instructions")
            color: LVColor.White0
            font: LVFont.Body13
        }
        Item {
            Layout.preferredWidth: parent.width
            Layout.preferredHeight: 8
        }
        Text {
            id: description
            Layout.preferredWidth: parent.width
            wrapMode: Text.WordWrap
            textFormat: Text.RichText  // 启用富文本支持
            text: root.guideText
            color: LVColor.Grey4
            font: LVFont.SubtitleRegular12

            onLinkActivated: {
                Qt.openUrlExternally(link)  // 打开浏览器并访问链接
            }
        }
        Item {
            Layout.preferredWidth: parent.width
            Layout.preferredHeight: 24
        }
        RowLayout {
            id: buttonRow
            Layout.alignment: Qt.AlignRight  // 按钮整体向右对齐
            spacing: 16  // 按钮之间的间距

            LVButton {
                id: confirmBtn
                Layout.preferredWidth: 72
                Layout.preferredHeight: 24
                Layout.alignment: Qt.AlignRight
                primary: true
                text: i18n.tr("ok")
                onClicked: {
                    if (viewModel) {
                        viewModel.handleConfirm();
                    }
                    root.close()  // 关闭窗口
                }
            }

            LVButton {
                id: cancelBtn
                Layout.preferredWidth: 72
                Layout.preferredHeight: 24
                Layout.alignment: Qt.AlignRight
                text: i18n.tr("cancel")
                onClicked: {
                    if (viewModel) {
                        viewModel.handleCancel();
                    }
                    root.close()  // 关闭窗口
                }
            }
        }

        Item {
            Layout.preferredWidth: parent.width
            Layout.preferredHeight: 24
        }
    }
}
