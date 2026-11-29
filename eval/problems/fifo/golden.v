module fifo (
    input  wire       clk,
    input  wire       rst,
    input  wire       wr_en,
    input  wire       rd_en,
    input  wire [7:0] din,
    output reg  [7:0] dout,
    output wire       full,
    output wire       empty
);
    reg [7:0] mem [0:7];
    reg [3:0] wptr, rptr;
    assign empty = (wptr == rptr);
    assign full  = ((wptr - rptr) == 4'd8);
    always @(posedge clk) begin
        if (rst) begin
            wptr <= 4'd0;
            rptr <= 4'd0;
            dout <= 8'd0;
        end else begin
            if (wr_en && !full) begin
                mem[wptr[2:0]] <= din;
                wptr <= wptr + 4'd1;
            end
            if (rd_en && !empty) begin
                dout <= mem[rptr[2:0]];
                rptr <= rptr + 4'd1;
            end
        end
    end
endmodule
