B /**************************************************************************
 *   @fileName      LokiAuthorPopupWindow.qml
 *   @projectName   VideoFusion
 *   @date          2023-10-08
 *   @author        huangzengtao
 *   @brief         Loki资源作者信息面板
 *   @copyright     Copyright © 2023 Bytedance All rights reserved.
 **************************************************************************/
import FusionUI
import MaterialPanel
import QtQuick 2.15

import VECreator
LVPopupWindow {
    property string author
    property real xMargin: 4
    property real yMargin: 2

    id: lokiAuthorPopUp
    modality: Qt.NonModal
    flags: Qt.ToolTip | Qt.FramelessWindowHint | Qt.WindowTransparentForInput | Qt.WindowDoesNotAcceptFocus
    width: 2 * xMargin + authorName.width
    height: 2 * yMargin + authorName.height
    
    // 主体
    Rectangle {
        id: mainRect
        anchors.fill: parent
        radius: 4
        clip: true
        color: LVColor.Black0

        // 作者名称
        Text {
            id: authorName
            property int myMaxWidth: 200
            width: myMaxWidth
            onTextChanged: width = Math.min(myMaxWidth, paintedWidth)
            height: contentHeight
            wrapMode: Text.Wrap
            text: i18n.tr("pc_voice_author").arg(author)
            color: LVColor.Text_Secondary

            anchors {
                left: parent.left
                top: parent.top
                leftMargin: xMargin
                topMargin: yMargin
            }
        }
    }
}