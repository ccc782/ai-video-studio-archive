simport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel
import VECreator

import GeneralBizUI
import HomeScene

QUIButton {
    id: root

    property MediaFilterSortProxy sortProxy : null
    property alias entryType: filteMenu.entryType
    property bool popupAlignRight: false
    property bool openColorMode: false
    property string colorModeSvgProvider: openColorMode ? "image://modecolor/" : ""

    implicitHeight: 24
    implicitWidth: buttonRowLayout.implicitWidth

    signal filterTypeChanged()

    onSortProxyChanged: {
        if(root.sortProxy)
        {
            filteMenu.sortProxy = root.sortProxy
            filter_desc.text = filteMenu.transferModelText(root.sortProxy.media_filter_type_)
            filteMenu.sortProxy.sigMediaFilterTypeChanged.connect(()=>{
                if(root.sortProxy != null)
                    filter_desc.text = filteMenu.transferModelText(root.sortProxy.media_filter_type_)
            }
            )
        }
    }
    defaultColor:  buttonMouseArea.bPressed ? LVColor.Transparency_Black_010 : (buttonMouseArea.containsMouse ? (openColorMode ? LVColor.Fill_TransParency_Hover :LVColor.White1A) : (openColorMode ? LVColor.Fill_TransParency_Block : LVColor.Fill_Button_Level2))
    hoveredMaskColor: LVColor.Clear
    checkedMaskColor: LVColor.Black4

    RowLayout {
        id: buttonRowLayout
        anchors.centerIn: parent
        spacing: 0

        Item {
            Layout.preferredWidth: 8
            Layout.fillHeight: true
        }

        Text {
            id: filter_desc
            text: i18n.tr("pc_all")
            font: LVFont.ButtonRegular11
            color: openColorMode ? LVColor.Text_Primary : LVColor.White0
        }

        Image {
            id: filter_img
            Layout.preferredWidth: 14
            Layout.preferredHeight: 10
            Layout.leftMargin: 4
            sourceSize: Qt.size(14 * 2, 10 * 2)
            source: colorModeSvgProvider +"qrc:/HomeScene/resources/menu_filter.svg"
        }

        Item {
            Layout.preferredWidth: 8
            Layout.fillHeight: true
        }
    }

    Item {
        anchors {
            top: parent.bottom
            topMargin: 5
            left: parent.left
        }

        width: filteMenu.width
        height: filteMenu.height

        VECloudMediaFilterMenu {
            id: filteMenu
            closePolicy: buttonMouseArea.containsMouse ? Popup.NoAutoClose : (Popup.CloseOnEscape | Popup.CloseOnPressOutside)
            uiFrom: MediaFilterSortProxy.KFromToolBar
            onSigFilterTypeChanged: {
                filterTypeChanged()
            }
        }
    }

    MouseArea {
        property bool bPressed: false
        id: buttonMouseArea
        anchors.fill: parent
        hoverEnabled: true
        onPressed: {
            bPressed = true
        }

        onReleased: {
            bPressed = false
        }

        onClicked: {
            if(!filteMenu.visible) {
                if (!popupAlignRight) {
                    filteMenu.popup(0,0)
                } else {
                    filteMenu.popup(root.implicitWidth - filteMenu.implicitWidth, 0)
                }
            } else {
                filteMenu.close()
            }
        }
    }
}
