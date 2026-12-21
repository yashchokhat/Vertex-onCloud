module vertex.local/oncloud/desktop

go 1.26.0

require (
	github.com/Microsoft/go-winio v0.6.2
	github.com/aws/aws-sdk-go-v2 v1.39.2
	github.com/aws/aws-sdk-go-v2/credentials v1.18.16
	github.com/aws/aws-sdk-go-v2/service/s3 v1.88.0
	github.com/wailsapp/wails/v3 v3.0.0
	vertex.local/oncloud v0.0.0
)

replace vertex.local/oncloud => ..
