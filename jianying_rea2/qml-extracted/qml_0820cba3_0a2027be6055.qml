import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import MaterialPanel

import VECreator
import GeneralBizUI
import HomeScene

QUIButton {
    id: sortBtn

    property MediaFilterSortProxy sortProxy : null
    property bool popupAlignRight: false
    property bool openColorMode: false
    property string colorModeSvgProvider: openColorMode ? "image://modecolor/" : ""
    property bool limitSvgSourceSize: AbTestConfigSettings.enableSvgSourceSizeLimit

    implicitHeight: 24
    implicitWidth: buttonRowLayout.implicitWidth

    signal sigMainSortTypeChanged()
    signal sigSubSortTypeChanged()

    onSortProxyChanged: {
        if(sortBtn.sortProxy)
            sortMenu.sortProxy = sortBtn.sortProxy
    }
    defaultColor: buttonMouseArea.bPressed ? LVColor.Transparency_Black_010 : (buttonMouseArea.containsMouse ? (openColorMode ? LVColor.Fill_TransParency_Hover :LVColor.White1A) : (openColorMode ? LVColor.Fill_TransParency_Block : LVColor.Fill_Button_Level2))
    hoveredMaskColor: openColorMode ? LVColor.Fill_TransParency_Hover : LVColor.Clear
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
            id: sort_desc
            text: i18n.tr("pc_sort")
            font: LVFont.ButtonRegular11
            color: openColorMode ? LVColor.Text_Primary : LVColor.White0
        }

        Image {
            id: sort_img
            Layout.preferredWidth: 14
            Layout.preferredHeight: 10
            Layout.leftMargin: 4
            sourceSize: limitSvgSourceSize ? Qt.size(14, 12) : Qt.size(14 * 2, 10 * 2)
            source: colorModeSvgProvider + "qrc:/HomeScene/resources/menu_sort.svg"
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

        width: sortMenu.width
        height: sortMenu.height

        VECloudMediaSortMenuPage{
            id: sortMenu
            uiFrom: MediaFilterSortProxy.KFromToolBar
            closePolicy: buttonMouseArea.containsMouse ? Popup.NoAutoClose : (Popup.CloseOnEscape | Popup.CloseOnPressOutside)
            onSigMainSortChanged: {
                sigMainSortTypeChanged()
            }
            onSigSubSortChanged: {
                sigSubSortTypeChanged()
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
            if(!sortMenu.visible) {
                if (!popupAlignRight) {
                    sortMenu.popup(0,0)
                } else {
                    sortMenu.popup(sortBtn.implicitWidth - sortMenu.implicitWidth, 0)
                }
            }
            else {
                sortMenu.close()
            }
        }
    }
}
