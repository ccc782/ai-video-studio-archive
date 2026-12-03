import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: root
    property string imageUrl: ""
    property string title: ""
    property string description: ""
 
    // background image
    Image {
        id: bannerBackgroundImage
        anchors {
            fill: parent
        }
        source: imageUrl
    }

    ColumnLayout {
        y: 412
        spacing: 4

        // title
        Text {
            id: titleText
            text: title
            color: Qt.rgba(255, 255, 255, 1)
            font {
                weight: Font.Bold
                pixelSize: 24
            }
            lineHeightMode: Text.FixedHeight
            lineHeight: 32
            wrapMode: Text.Wrap
            Layout.preferredWidth: 417
            Layout.leftMargin: 42
        }
        
        // description
        Text {
            id: descriptionText
            text: description
            color: Qt.rgba(246, 247, 254, 0.7)
            font {
                weight: Font.Normal
                pixelSize: 14
            }
            lineHeightMode: Text.FixedHeight
            lineHeight: 20
            wrapMode: Text.Wrap
            Layout.preferredWidth: 417
            Layout.leftMargin: 42
        }
    }
}